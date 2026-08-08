import { ethers, upgrades } from "hardhat";
import * as fs from "fs";
import * as path from "path";

import { deploymentDir, deploymentFile, nativeSymbol, networkName } from "./networks";

/**
 * Fresh deployment of the prediction market at V5.
 *
 * `deploy.ts` deploys V1 for history's sake — that is the right entry point only for a
 * proxy that then walks the upgrade chain. On a new chain (Chiliz, Base) there is nothing
 * to preserve, so deploy the current implementation directly and skip four no-op upgrades.
 *
 * A fresh V5 proxy needs no `initializeV5()`: `initialize` sets the V5 parameters itself.
 * That call is only for proxies arriving from V4.
 */
async function main() {
  const [deployer] = await ethers.getSigners();
  const network = await ethers.provider.getNetwork();
  const name = networkName(network.chainId);
  const symbol = nativeSymbol(network.chainId);

  const balance = await ethers.provider.getBalance(deployer.address);
  console.log("Deployer:", deployer.address);
  console.log("Balance:", ethers.formatEther(balance), symbol);
  console.log("Network:", name, "Chain ID:", network.chainId.toString());

  if (balance === 0n) {
    throw new Error(`Deployer has no ${symbol}. Fund it before deploying.`);
  }

  const file = deploymentFile(name);

  if (fs.existsSync(file)) {
    const existing = JSON.parse(fs.readFileSync(file, "utf8"));
    throw new Error(
      `A deployment already exists at ${file} (proxy ${existing.proxyAddress}). ` +
        `Use scripts/upgrade-v5.ts to upgrade it, or move that file aside to redeploy.`,
    );
  }

  console.log("\nDeploying BigMarketV5 as a UUPS proxy...");
  const BigMarketV5 = await ethers.getContractFactory("BigMarketV5");
  const market = await upgrades.deployProxy(BigMarketV5, [deployer.address], {
    kind: "uups",
    initializer: "initialize",
    timeout: 600000,
    pollingInterval: 5000,
  });
  await market.waitForDeployment();

  const proxyAddress = await market.getAddress();
  const implementationAddress = await upgrades.erc1967.getImplementationAddress(proxyAddress);

  console.log("Proxy:", proxyAddress);
  console.log("Implementation:", implementationAddress);

  // Confirm the V5 parameters actually landed, rather than assuming the initializer ran.
  const disputeWindow = await market.disputeWindow();

  if (disputeWindow === 0n) {
    throw new Error("V5 parameters are unset after deploy — initialize did not run");
  }

  console.log("\nParameters:");
  console.log("  dispute window   ", `${Number(disputeWindow) / 3600}h`);
  console.log("  dispute bond     ", ethers.formatEther(await market.disputeBond()), symbol);
  console.log("  exit fee         ", `${Number(await market.exitFeeBps()) / 100}%`);
  console.log("  creator fee share", `${Number(await market.creatorFeeShareBps()) / 100}% of the platform fee`);

  const dir = deploymentDir();

  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  fs.writeFileSync(
    file,
    JSON.stringify(
      {
        contract: "BigMarketV5",
        network: name,
        chainId: network.chainId.toString(),
        proxyAddress,
        implementationAddress,
        owner: deployer.address,
        deployer: deployer.address,
        version: "V5",
        timestamp: new Date().toISOString(),
      },
      null,
      2,
    ),
  );

  const artifactPath = path.join(
    __dirname,
    "../artifacts/contracts/BigMarketV5.sol/BigMarketV5.json",
  );

  if (fs.existsSync(artifactPath)) {
    const artifact = JSON.parse(fs.readFileSync(artifactPath, "utf8"));
    fs.writeFileSync(
      path.join(__dirname, "../../frontend/lib/abi.json"),
      JSON.stringify(artifact.abi, null, 2),
    );
    console.log("\nABI copied to frontend/lib/abi.json");
  }

  console.log(`Saved to deployments/${name}.json`);
  console.log("\nNext steps:");
  console.log(`1. NEXT_PUBLIC_CONTRACT_ADDRESS=${proxyAddress} in frontend/.env.local`);
  console.log("2. Grant a resolver:  setResolver(address, true)");
  console.log("3. Authorize creators: npm run authorize");
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
