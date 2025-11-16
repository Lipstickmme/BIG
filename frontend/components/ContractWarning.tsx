"use client";

import { isValidContractAddress } from "@/lib/contract";

export function ContractWarning() {
  if (isValidContractAddress()) {
    return null;
  }

  return (
    <div className="bg-yellow-50 border border-yellow-200 text-yellow-800 px-4 py-3 rounded-lg mb-4">
      <p className="text-sm">
        ⚠️ Contract address not configured. Please set <code className="bg-yellow-100 px-1 rounded">NEXT_PUBLIC_CONTRACT_ADDRESS</code> in your environment variables.
      </p>
    </div>
  );
}

