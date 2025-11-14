import { ethers, upgrades } from "hardhat";
import * as fs from "fs";
import * as path from "path";

async function main() {
  const [deployer] = await ethers.getSigners();
  
  console.log("Deploying contracts with account:", deployer.address);
  console.log("Account balance:", (await ethers.provider.getBalance(deployer.address)).toString());

  const BigMarketV1 = await ethers.getContractFactory("BigMarketV1");
  
  console.log("Deploying BigMarket as UUPS proxy...");
  const bigMarket = await upgrades.deployProxy(
    BigMarketV1,
    [deployer.address],
    { 
      kind: "uups",
      initializer: "initialize"
    }
  );

  await bigMarket.waitForDeployment();
  
  const proxyAddress = await bigMarket.getAddress();
  const implementationAddress = await upgrades.erc1967.getImplementationAddress(proxyAddress);
  
  console.log("BigMarket Proxy deployed to:", proxyAddress);
  console.log("BigMarket Implementation deployed to:", implementationAddress);
  console.log("Owner address:", deployer.address);

  // Save deployment info
  const deploymentInfo = {
    network: "amoy",
    chainId: 80002,
    proxyAddress,
    implementationAddress,
    owner: deployer.address,
    deployer: deployer.address,
    timestamp: new Date().toISOString(),
  };

  const deploymentPath = path.join(__dirname, "../deployments");
  if (!fs.existsSync(deploymentPath)) {
    fs.mkdirSync(deploymentPath, { recursive: true });
  }

  fs.writeFileSync(
    path.join(deploymentPath, "amoy.json"),
    JSON.stringify(deploymentInfo, null, 2)
  );

  // Copy ABI to frontend
  const artifactPath = path.join(__dirname, "../artifacts/contracts/contracts/BigMarketV1.sol/BigMarketV1.json");
  if (fs.existsSync(artifactPath)) {
    const artifact = JSON.parse(fs.readFileSync(artifactPath, "utf8"));
    const frontendAbiPath = path.join(__dirname, "../../frontend/lib/abi.json");
    const frontendAbiDir = path.dirname(frontendAbiPath);
    if (!fs.existsSync(frontendAbiDir)) {
      fs.mkdirSync(frontendAbiDir, { recursive: true });
    }
    fs.writeFileSync(frontendAbiPath, JSON.stringify(artifact.abi, null, 2));
    console.log("ABI copied to frontend/lib/abi.json");
  }

  console.log("\nDeployment info saved to deployments/amoy.json");
  console.log("\nNext steps:");
  console.log("1. Copy the proxy address to frontend/.env.local as NEXT_PUBLIC_CONTRACT_ADDRESS");
  console.log("2. Authorize creator addresses if needed");
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });

