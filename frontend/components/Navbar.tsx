"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { ConnectButton } from "@rainbow-me/rainbowkit";

export function Navbar() {
  const pathname = usePathname();

  const navItems = [
    { href: "/", label: "Home" },
    { href: "/create", label: "Create" },
    { href: "/whitelist", label: "Whitelist" },
  ];

  return (
    <nav className="border-b border-gray-800/50 bg-black/80 backdrop-blur-xl sticky top-0 z-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between min-h-[400px] py-4">
          <div className="flex items-center space-x-8">
            <Link href="/" className="flex items-center">
              <div className="relative h-[400px] w-auto">
                <Image
                  src="/logo.png"
                  alt="BIG Market"
                  width={1400}
                  height={500}
                  className="h-[400px] w-auto object-contain"
                  priority
                />
              </div>
            </Link>
            <div className="hidden md:flex space-x-1">
              {navItems.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                    pathname === item.href
                      ? "bg-gray-800/50 text-white"
                      : "text-gray-400 hover:text-white hover:bg-gray-800/30"
                  }`}
                >
                  {item.label}
                </Link>
              ))}
            </div>
          </div>
          <ConnectButton />
        </div>
      </div>
    </nav>
  );
}

