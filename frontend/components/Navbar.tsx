"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useAccount, useReadContract } from "wagmi";
import { ConnectButton } from "@rainbow-me/rainbowkit";
import { DarkModeToggle } from "./DarkModeToggle";
import { CONTRACT_ADDRESS, isValidContractAddress } from "@/lib/contract";
import { BIG_MARKET_ABI } from "@/lib/abi";

export function Navbar() {
  const pathname = usePathname();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const { address, isConnected } = useAccount();

  const { data: owner } = useReadContract({
    address: CONTRACT_ADDRESS,
    abi: BIG_MARKET_ABI,
    functionName: "owner",
    query: {
      enabled: isValidContractAddress() && isConnected,
    },
  });

  const isOwner = !!(owner && address && typeof owner === "string" && owner.toLowerCase() === address.toLowerCase());

  const navItems: Array<{ href: string; label: string; tag?: string; external?: boolean; ownerOnly?: boolean }> = [
    { href: "/", label: "Home" },
    { href: "/create", label: "Create" },
    { href: "/portfolio", label: "Portfolio" },
    { href: "/whitelist", label: "Whitelist", ownerOnly: true },
    { href: "https://www.gib.casino", label: "GIB Sports", tag: "Use VPN", external: true },
  ];

  const visibleNavItems = navItems.filter((item) => !item.ownerOnly || isOwner);

  // Close mobile menu when route changes
  useEffect(() => {
    setIsMobileMenuOpen(false);
  }, [pathname]);

  // Prevent body scroll when menu is open
  useEffect(() => {
    if (isMobileMenuOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "unset";
    }
    return () => {
      document.body.style.overflow = "unset";
    };
  }, [isMobileMenuOpen]);

  return (
    <nav className="border-b border-gray-200/50 dark:border-gray-700/50 bg-white/0 dark:bg-gray-900/0 backdrop-blur-sm sticky top-0 z-50">
      <div className="max-w-7xl mx-auto px-3 sm:px-4 lg:px-6">
        <div className="flex items-center justify-between h-36 py-0.5">
          <div className="flex items-center space-x-6">
            <Link href="/" className="flex items-center">
              <div className="relative h-56 w-auto">
                <Image
                  src="/logo.png"
                  alt="BIG Market"
                  width={1400}
                  height={500}
                  className="h-56 w-auto object-contain"
                  priority
                />
                <span className="absolute top-3 left-3 px-3 py-1 text-xs font-semibold rounded-full bg-orange-600 text-white shadow-md">
                  Beta
                </span>
              </div>
            </Link>
            <div className="hidden md:flex space-x-1">
              {visibleNavItems.map((item) => {
                if (item.external) {
                  return (
                    <a
                      key={item.href}
                      href={item.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="relative group px-3 py-1.5 rounded-lg text-sm font-medium transition-all text-gray-700 dark:text-gray-300 hover:text-orange-600 dark:hover:text-orange-400 hover:bg-orange-50 dark:hover:bg-orange-900/20 whitespace-nowrap"
                    >
                      <span className="flex items-center gap-2">
                        <span>{item.label}</span>
                      </span>
                      {item.tag && (
                        <span className="absolute -top-3 left-1/2 -translate-x-1/2 text-[10px] px-2 py-0.5 rounded-full bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-200 border border-orange-200/60 dark:border-orange-700/60 shadow-sm opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                          {item.tag}
                        </span>
                      )}
                    </a>
                  );
                }
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-all ${
                      pathname === item.href
                        ? "bg-orange-100 dark:bg-orange-900/30 text-orange-700 dark:text-orange-400"
                        : "text-gray-700 dark:text-gray-300 hover:text-orange-600 dark:hover:text-orange-400 hover:bg-orange-50 dark:hover:bg-orange-900/20"
                    }`}
                  >
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
          <div className="flex items-center gap-3">
            <DarkModeToggle />
            <div className="hidden md:block">
              <ConnectButton />
            </div>
            {/* Mobile menu button */}
            <button
              onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              className="md:hidden p-2 rounded-lg text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
              aria-label="Toggle menu"
            >
              <svg
                className="w-6 h-6"
                fill="none"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                {isMobileMenuOpen ? (
                  <path d="M6 18L18 6M6 6l12 12" />
                ) : (
                  <path d="M4 6h16M4 12h16M4 18h16" />
                )}
              </svg>
            </button>
          </div>
        </div>
      </div>

      {/* Mobile menu overlay */}
      {isMobileMenuOpen && (
        <>
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-black/50 z-[9998] md:hidden"
            onClick={() => setIsMobileMenuOpen(false)}
          />
          {/* Slide-in menu */}
          <div
            className={`fixed top-0 right-0 h-full w-80 bg-white dark:bg-gray-900 shadow-2xl z-[9999] transform transition-transform duration-300 ease-in-out md:hidden ${
              isMobileMenuOpen ? "translate-x-0" : "translate-x-full"
            }`}
          >
            <div className="flex flex-col h-full">
              {/* Menu header */}
              <div className="flex items-center justify-between p-4 border-b border-gray-200 dark:border-gray-700">
                <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100 font-heading">Menu</h2>
                <button
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="p-2 rounded-lg text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800"
                  aria-label="Close menu"
                >
                  <svg
                    className="w-6 h-6"
                    fill="none"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                  >
                    <path d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>

              {/* Menu items */}
              <div className="flex-1 overflow-y-auto p-4">
                <div className="space-y-2">
                  {visibleNavItems.map((item) => {
                    if (item.external) {
                      return (
                        <a
                          key={item.href}
                          href={item.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="relative group block px-4 py-3 rounded-lg text-base font-medium transition-all text-gray-700 dark:text-gray-300 hover:text-orange-600 dark:hover:text-orange-400 hover:bg-orange-50 dark:hover:bg-orange-900/20"
                          onClick={() => setIsMobileMenuOpen(false)}
                        >
                          <span className="flex items-center gap-3">
                            <span>{item.label}</span>
                            {item.tag && (
                              <span className="absolute -top-2 left-1/2 -translate-x-1/2 text-[10px] px-2 py-0.5 rounded-full bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-200 border border-orange-200/60 dark:border-orange-700/60 shadow-sm opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                                {item.tag}
                              </span>
                            )}
                          </span>
                        </a>
                      );
                    }
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        className={`block px-4 py-3 rounded-lg text-base font-medium transition-all ${
                          pathname === item.href
                            ? "bg-orange-100 dark:bg-orange-900/30 text-orange-700 dark:text-orange-400"
                            : "text-gray-700 dark:text-gray-300 hover:text-orange-600 dark:hover:text-orange-400 hover:bg-orange-50 dark:hover:bg-orange-900/20"
                        }`}
                        onClick={() => setIsMobileMenuOpen(false)}
                      >
                          <span>{item.label}</span>
                      </Link>
                    );
                  })}
                </div>
              </div>

              {/* Connect button at bottom */}
              <div className="p-4 border-t border-gray-200 dark:border-gray-700">
                <ConnectButton />
              </div>
            </div>
          </div>
        </>
      )}
    </nav>
  );
}

