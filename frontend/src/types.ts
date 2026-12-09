export interface Land {
  id: number;
  surveyNumber: string;
  location: string;
  area: bigint;
  owner: string;
  documentHash: string;
  status: number;
  registeredAt: number;
  updatedAt: number;
}

export interface TransferRequest {
  id: number;
  landId: number;
  seller: string;
  buyer: string;
  price: bigint;
  buyerApproved: boolean;
  registrarApproved: boolean;
  completed: boolean;
  cancelled: boolean;
}

export const LAND_STATUS: Record<number, string> = {
  0: "Registered",
  1: "Pending transfer",
  2: "Disputed",
};

export function transferState(t: TransferRequest): string {
  if (t.completed) return "Completed";
  if (t.cancelled) return "Cancelled";
  if (t.buyerApproved && !t.registrarApproved) return "Awaiting registrar";
  if (!t.buyerApproved && t.registrarApproved) return "Awaiting buyer";
  return "Awaiting buyer";
}

export function isActive(t: TransferRequest): boolean {
  return !t.completed && !t.cancelled;
}
