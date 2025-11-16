"use client";

import { useState, useEffect } from "react";
import { useAccount, useReadContract, useWriteContract, useWaitForTransactionReceipt } from "wagmi";
import { Navbar } from "@/components/Navbar";
import { CONTRACT_ADDRESS, formatAddress, isValidContractAddress } from "@/lib/contract";
import { isAddress } from "viem";
import { BIG_MARKET_ABI } from "@/lib/abi";

export default function WhitelistPage() {
  const { address, isConnected } = useAccount();
  const [newAddress, setNewAddress] = useState("");
  const [checkAddress, setCheckAddress] = useState("");

  const { data: owner } = useReadContract({
    address: CONTRACT_ADDRESS,
    abi: BIG_MARKET_ABI,
    functionName: "owner",
    query: {
      enabled: isValidContractAddress() && isConnected,
    },
  });

  const isOwner = owner && address && typeof owner === 'string' && address.toLowerCase() === owner.toLowerCase();
  
  // Debug info
  useEffect(() => {
    if (isConnected && owner && address && typeof owner === 'string') {
      console.log("Owner check:", {
        owner: owner,
        address: address,
        isOwner: isOwner,
        match: owner.toLowerCase() === address.toLowerCase()
      });
    }
  }, [owner, address, isOwner, isConnected]);

  const { data: isAuthorized } = useReadContract({
    address: CONTRACT_ADDRESS,
    abi: BIG_MARKET_ABI,
    functionName: "authorizedCreators",
    args: [checkAddress as `0x${string}`],
    query: { enabled: isAddress(checkAddress) },
  });

  const { data: authorizeHash, writeContract: authorizeCreator, isPending: isAuthorizing } = useWriteContract();
  const { isLoading: isAuthorizeConfirming, isSuccess: authorizeSuccess } = useWaitForTransactionReceipt({ hash: authorizeHash });

  const { data: revokeHash, writeContract: revokeCreator, isPending: isRevoking } = useWriteContract();
  const { isLoading: isRevokeConfirming, isSuccess: revokeSuccess } = useWaitForTransactionReceipt({ hash: revokeHash });

  const handleAuthorize = () => {
    if (!isAddress(newAddress)) {
      alert("Invalid address");
      return;
    }

    authorizeCreator({
      address: CONTRACT_ADDRESS,
      abi: BIG_MARKET_ABI,
      functionName: "authorizeCreator",
      args: [newAddress as `0x${string}`],
    });
  };

  const handleRevoke = (addressToRevoke: string) => {
    if (!isAddress(addressToRevoke)) {
      alert("Invalid address");
      return;
    }

    if (!confirm(`Are you sure you want to revoke authorization for ${formatAddress(addressToRevoke)}?`)) {
      return;
    }

    revokeCreator({
      address: CONTRACT_ADDRESS,
      abi: BIG_MARKET_ABI,
      functionName: "revokeCreator",
      args: [addressToRevoke as `0x${string}`],
    });
  };

  if (!isConnected) {
    return (
      <div className="min-h-screen bg-white text-gray-900">
        <Navbar />
        <main className="max-w-2xl mx-auto px-3 sm:px-4 lg:px-6 py-8">
          <div className="text-center py-12">
            <p className="text-gray-400">Please connect your wallet</p>
          </div>
        </main>
      </div>
    );
  }

  if (!isOwner) {
    return (
      <div className="min-h-screen bg-white text-gray-900">
        <Navbar />
        <main className="max-w-2xl mx-auto px-3 sm:px-4 lg:px-6 py-8">
          <div className="text-center py-12">
            <p className="text-gray-400">Only the owner can manage authorized creators</p>
          </div>
        </main>
      </div>
    );
  }

  if (authorizeSuccess || revokeSuccess) {
    window.location.reload();
  }

  return (
    <div className="min-h-screen bg-white text-gray-900">
      <Navbar />
      <main className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <h1 className="text-3xl font-bold mb-6">Manage Authorized Creators</h1>

        <div className="bg-white border border-gray-200 rounded-lg p-6 mb-6 shadow-sm">
          <h2 className="text-xl font-semibold mb-4 text-gray-900">Authorize New Creator</h2>
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium mb-2 text-gray-700">Address</label>
              <input
                type="text"
                value={newAddress}
                onChange={(e) => setNewAddress(e.target.value)}
                placeholder="0x..."
                className="w-full px-4 py-2 bg-white border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-purple-500 font-mono text-sm text-gray-900"
              />
            </div>
            <button
              onClick={handleAuthorize}
              disabled={isAuthorizing || isAuthorizeConfirming || !isAddress(newAddress)}
              className="w-full px-6 py-3 bg-purple-600 hover:bg-purple-700 rounded-lg font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isAuthorizing || isAuthorizeConfirming ? "Authorizing..." : "Authorize Creator"}
            </button>
          </div>
        </div>

        <div className="bg-white border border-gray-200 rounded-lg p-6 mb-6 shadow-sm">
          <h2 className="text-xl font-semibold mb-4 text-gray-900">Check Authorization Status</h2>
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium mb-2 text-gray-700">Address</label>
              <input
                type="text"
                value={checkAddress}
                onChange={(e) => setCheckAddress(e.target.value)}
                placeholder="0x..."
                className="w-full px-4 py-2 bg-white border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-purple-500 font-mono text-sm text-gray-900"
              />
            </div>
            {checkAddress && isAddress(checkAddress) && (
              <div className="p-4 bg-gray-50 border border-gray-200 rounded-lg">
                <p className="text-sm text-gray-600 mb-1">Status:</p>
                <p className={`font-semibold ${isAuthorized === true ? "text-green-600" : "text-red-600"}`}>
                  {isAuthorized === true ? "Authorized" : "Not Authorized"}
                </p>
                {isAuthorized === true && (
                  <button
                    onClick={() => handleRevoke(checkAddress)}
                    disabled={isRevoking || isRevokeConfirming}
                    className="mt-4 w-full px-4 py-2 bg-red-600 hover:bg-red-700 rounded-lg text-sm disabled:opacity-50"
                  >
                    {isRevoking || isRevokeConfirming ? "Revoking..." : "Revoke Authorization"}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="bg-white border border-gray-200 rounded-lg p-6 shadow-sm">
          <h2 className="text-xl font-semibold mb-4 text-gray-900">Owner Address</h2>
          <p className="text-sm text-gray-600 mb-1">Current owner:</p>
          <p className="font-mono text-sm mb-2 text-gray-900">{owner || "Loading..."}</p>
          <p className="text-sm text-gray-600 mb-1">Your address:</p>
          <p className="font-mono text-sm mb-2 text-gray-900">{address || "Not connected"}</p>
          <p className={`text-sm font-semibold ${isOwner ? "text-green-600" : "text-red-600"}`}>
            Status: {isOwner ? "✅ You are the owner" : "❌ You are not the owner"}
          </p>
        </div>
      </main>
    </div>
  );
}

