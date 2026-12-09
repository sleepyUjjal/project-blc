import { expect } from "chai";
import { ethers } from "hardhat";
import { loadFixture } from "@nomicfoundation/hardhat-toolbox/network-helpers";
import type { LandRegistry } from "../typechain-types";

describe("LandRegistry", function () {
  async function deployFixture() {
    const [admin, registrar, alice, bob, carol, outsider] =
      await ethers.getSigners();
    const LandRegistry = await ethers.getContractFactory("LandRegistry");
    const registry = (await LandRegistry.deploy()) as unknown as LandRegistry;
    await registry.waitForDeployment();
    await registry.addRegistrar(registrar.address);
    return { registry, admin, registrar, alice, bob, carol, outsider };
  }

  async function registerSample(registry: LandRegistry, registrar: any, owner: string) {
    const tx = await registry
      .connect(registrar)
      .registerLand("SN-001", "12 Elm Street", 1200, owner, "ipfs://deed-001");
    await tx.wait();
    return 1n;
  }

  describe("Deployment & roles", function () {
    it("makes the deployer an admin and registrar", async function () {
      const { registry, admin } = await loadFixture(deployFixture);
      expect(await registry.admin()).to.equal(admin.address);
      expect(await registry.isRegistrar(admin.address)).to.equal(true);
    });

    it("lets only the admin add or remove registrars", async function () {
      const { registry, registrar, outsider } = await loadFixture(deployFixture);
      expect(await registry.isRegistrar(registrar.address)).to.equal(true);

      await expect(
        registry.connect(outsider).addRegistrar(outsider.address)
      ).to.be.revertedWith("LandRegistry: admin only");

      await expect(registry.removeRegistrar(registrar.address))
        .to.emit(registry, "RegistrarRemoved")
        .withArgs(registrar.address);
      expect(await registry.isRegistrar(registrar.address)).to.equal(false);
    });

    it("does not allow removing the admin", async function () {
      const { registry, admin } = await loadFixture(deployFixture);
      await expect(
        registry.removeRegistrar(admin.address)
      ).to.be.revertedWith("LandRegistry: cannot remove admin");
    });
  });

  describe("Registering land", function () {
    it("registers a parcel and records the owner history", async function () {
      const { registry, registrar, alice } = await loadFixture(deployFixture);
      await expect(
        registry
          .connect(registrar)
          .registerLand("SN-001", "12 Elm Street", 1200, alice.address, "ipfs://deed")
      )
        .to.emit(registry, "LandRegistered")
        .withArgs(1n, alice.address, "SN-001", "12 Elm Street", 1200n);

      const land = await registry.getLand(1);
      expect(land.surveyNumber).to.equal("SN-001");
      expect(land.owner).to.equal(alice.address);
      expect(land.area).to.equal(1200n);
      expect(await registry.landCount()).to.equal(1n);

      const history = await registry.getOwnershipHistory(1);
      expect(history).to.deep.equal([alice.address]);
    });

    it("rejects non-registrars", async function () {
      const { registry, outsider, alice } = await loadFixture(deployFixture);
      await expect(
        registry
          .connect(outsider)
          .registerLand("SN-X", "Nowhere", 10, alice.address, "")
      ).to.be.revertedWith("LandRegistry: registrar only");
    });

    it("rejects duplicate survey numbers", async function () {
      const { registry, registrar, alice } = await loadFixture(deployFixture);
      await registerSample(registry, registrar, alice.address);
      await expect(
        registry
          .connect(registrar)
          .registerLand("SN-001", "Other", 50, alice.address, "")
      ).to.be.revertedWith("LandRegistry: survey exists");
    });

    it("rejects invalid input", async function () {
      const { registry, registrar, alice } = await loadFixture(deployFixture);
      await expect(
        registry.connect(registrar).registerLand("", "Loc", 10, alice.address, "")
      ).to.be.revertedWith("LandRegistry: survey required");
      await expect(
        registry.connect(registrar).registerLand("SN", "Loc", 0, alice.address, "")
      ).to.be.revertedWith("LandRegistry: area required");
      await expect(
        registry
          .connect(registrar)
          .registerLand("SN", "Loc", 10, ethers.ZeroAddress, "")
      ).to.be.revertedWith("LandRegistry: zero owner");
    });
  });

  describe("Documents & disputes", function () {
    it("lets the owner or a registrar update the deed hash", async function () {
      const { registry, registrar, alice, outsider } = await loadFixture(
        deployFixture
      );
      await registerSample(registry, registrar, alice.address);

      await expect(registry.connect(alice).updateDocument(1, "ipfs://new"))
        .to.emit(registry, "DocumentUpdated")
        .withArgs(1n, "ipfs://new", alice.address);

      await expect(
        registry.connect(outsider).updateDocument(1, "ipfs://hack")
      ).to.be.revertedWith("LandRegistry: not authorized");
    });

    it("lets a registrar flag and resolve a dispute", async function () {
      const { registry, registrar, alice } = await loadFixture(deployFixture);
      await registerSample(registry, registrar, alice.address);

      await expect(registry.connect(registrar).flagDispute(1, "boundary overlap"))
        .to.emit(registry, "DisputeFlagged")
        .withArgs(1n, "boundary overlap", registrar.address);
      expect((await registry.getLand(1)).status).to.equal(2n);

      await expect(registry.connect(registrar).resolveDispute(1))
        .to.emit(registry, "DisputeResolved")
        .withArgs(1n, registrar.address);
      expect((await registry.getLand(1)).status).to.equal(0n);
    });

    it("blocks transfers while a parcel is disputed", async function () {
      const { registry, registrar, alice, bob } = await loadFixture(deployFixture);
      await registerSample(registry, registrar, alice.address);
      await registry.connect(registrar).flagDispute(1, "court order");

      await expect(
        registry.connect(alice).initiateTransfer(1, bob.address, 0)
      ).to.be.revertedWith("LandRegistry: land unavailable");
    });
  });

  describe("Ownership transfer", function () {
    it("completes a transfer after buyer and registrar approval", async function () {
      const { registry, registrar, alice, bob } = await loadFixture(deployFixture);
      await registerSample(registry, registrar, alice.address);

      await expect(
        registry.connect(alice).initiateTransfer(1, bob.address, ethers.parseEther("2"))
      )
        .to.emit(registry, "TransferInitiated")
        .withArgs(1n, 1n, alice.address, bob.address, ethers.parseEther("2"));
      expect((await registry.getLand(1)).status).to.equal(1n);

      await expect(registry.connect(bob).approveTransferAsBuyer(1))
        .to.emit(registry, "TransferApproved")
        .withArgs(1n, bob.address);

      await expect(registry.connect(registrar).approveTransferAsRegistrar(1))
        .to.emit(registry, "TransferCompleted")
        .withArgs(1n, 1n, alice.address, bob.address);

      const land = await registry.getLand(1);
      expect(land.owner).to.equal(bob.address);
      expect(land.status).to.equal(0n);
      expect(await registry.verifyOwnership(1, bob.address)).to.equal(true);
      expect(await registry.getOwnershipHistory(1)).to.deep.equal([
        alice.address,
        bob.address,
      ]);
    });

    it("requires buyer approval before registrar approval", async function () {
      const { registry, registrar, alice, bob } = await loadFixture(deployFixture);
      await registerSample(registry, registrar, alice.address);
      await registry.connect(alice).initiateTransfer(1, bob.address, 0);

      await expect(
        registry.connect(registrar).approveTransferAsRegistrar(1)
      ).to.be.revertedWith("LandRegistry: buyer not approved");
    });

    it("rejects transfers from non-owners", async function () {
      const { registry, registrar, alice, outsider } = await loadFixture(
        deployFixture
      );
      await registerSample(registry, registrar, alice.address);
      await expect(
        registry.connect(outsider).initiateTransfer(1, outsider.address, 0)
      ).to.be.revertedWith("LandRegistry: not owner");
    });

    it("rejects transferring to yourself", async function () {
      const { registry, registrar, alice } = await loadFixture(deployFixture);
      await registerSample(registry, registrar, alice.address);
      await expect(
        registry.connect(alice).initiateTransfer(1, alice.address, 0)
      ).to.be.revertedWith("LandRegistry: seller is buyer");
    });

    it("lets the seller cancel and reopens the land", async function () {
      const { registry, registrar, alice, bob } = await loadFixture(deployFixture);
      await registerSample(registry, registrar, alice.address);
      await registry.connect(alice).initiateTransfer(1, bob.address, 0);

      await expect(registry.connect(alice).cancelTransfer(1))
        .to.emit(registry, "TransferCancelled")
        .withArgs(1n, alice.address);
      expect((await registry.getLand(1)).status).to.equal(0n);

      // A closed request cannot be approved afterwards.
      await expect(
        registry.connect(bob).approveTransferAsBuyer(1)
      ).to.be.revertedWith("LandRegistry: request closed");
    });

    it("tracks every request for a parcel", async function () {
      const { registry, registrar, alice, bob } = await loadFixture(deployFixture);
      await registerSample(registry, registrar, alice.address);
      await registry.connect(alice).initiateTransfer(1, bob.address, 0);
      await registry.connect(alice).cancelTransfer(1);
      await registry.connect(alice).initiateTransfer(1, bob.address, 0);

      expect(await registry.getTransfersForLand(1)).to.deep.equal([1n, 2n]);
    });

    it("reports unknown parcels", async function () {
      const { registry, alice } = await loadFixture(deployFixture);
      await expect(registry.getLand(999)).to.be.revertedWith(
        "LandRegistry: unknown land"
      );
      expect(await registry.verifyOwnership(999, alice.address)).to.equal(false);
    });
  });
});
