import type { NextConfig } from "next";
const config: NextConfig = {
  transpilePackages: ["@rcyc/domain", "@rcyc/design-system"],
  devIndicators: false,
};
export default config;
