"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { ConnectButton } from "@rainbow-me/rainbowkit";

export function Navbar() {
  const pathname = usePathname();

  const navItems: Array<{ href: string; label: string; external?: boolean }> = [
    { href: "/", label: "Home" },
    { href: "/docs", label: "Docs" },
    { href: "/create", label: "Create" },
    { href: "/whitelist", label: "Whitelist" },
    { href: "https://www.gib.casino", label: "GIB Sports", external: true },
  ];

  return (
    <nav className="border-b border-gray-200/50 bg-white/0 backdrop-blur-sm sticky top-0 z-50">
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
              </div>
            </Link>
            <div className="hidden md:flex space-x-1">
              {navItems.map((item) => {
                if (item.external) {
                  return (
                    <a
                      key={item.href}
                      href={item.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1.5 rounded-lg text-sm font-medium transition-all text-gray-700 hover:text-orange-600 hover:bg-orange-50"
                    >
                      {item.label}
                    </a>
                  );
                }
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-all ${
                      pathname === item.href
                        ? "bg-orange-100 text-orange-700"
                        : "text-gray-700 hover:text-orange-600 hover:bg-orange-50"
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </div>
          </div>
          <ConnectButton />
        </div>
      </div>
    </nav>
  );
}

