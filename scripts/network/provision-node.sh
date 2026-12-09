#!/usr/bin/env bash
# Runs INSIDE a Multipass VM. Installs geth, unpacks the node bundle,
# initialises the datadir and starts the node under systemd.
set -euo pipefail

if ! command -v geth >/dev/null 2>&1; then
  sudo install -m 0755 /tmp/geth /usr/local/bin/geth
fi

sudo rm -rf /opt/landregistry
sudo mkdir -p /opt/landregistry
sudo tar -xzf /tmp/node.tar.gz -C /opt/landregistry
sudo chown -R ubuntu:ubuntu /opt/landregistry

# Initialise the genesis block.
geth --datadir /opt/landregistry init /opt/landregistry/genesis.json >/tmp/geth-init.log 2>&1

# Static peers are read from <datadir>/geth/static-nodes.json.
sudo mkdir -p /opt/landregistry/geth
sudo cp /opt/landregistry/static-nodes.json /opt/landregistry/geth/static-nodes.json

# Install and start the systemd unit generated for this node.
sudo cp /opt/landregistry/landregistry.service /etc/systemd/system/landregistry.service
sudo systemctl daemon-reload
sudo systemctl enable landregistry >/dev/null 2>&1
sudo systemctl restart landregistry

echo "provisioned"
