import type { Metadata } from "next";
import { Mulish } from "next/font/google";
import Script from "next/script";
import "./globals.css";
import NavigationLoadingOverlay from "@rcyc/design-system/navigation-loading";
const mulish = Mulish({
  subsets: ["latin"],
  variable: "--font-mulish",
  display: "swap",
});
export const metadata: Metadata = {
  title: "Pickleball Operations",
  description: "RCYC onboard operations",
};
export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={mulish.variable}>
      <body>
        {process.env.NODE_ENV === "development" && (
          <Script id="ignore-metamask-extension-errors" strategy="beforeInteractive">
            {`
              (() => {
                const isMetaMaskError = (value) => {
                  const message = String(value?.message ?? value ?? "");
                  const stack = String(value?.stack ?? "");
                  return message.includes("Failed to connect to MetaMask") ||
                    stack.includes("chrome-extension://nkbihfbeogaeaoehlefnkodbefgpgknn/");
                };
                window.addEventListener("error", (event) => {
                  if (!isMetaMaskError(event.error) &&
                      !String(event.filename).includes("nkbihfbeogaeaoehlefnkodbefgpgknn")) return;
                  event.preventDefault();
                  event.stopImmediatePropagation();
                }, true);
                window.addEventListener("unhandledrejection", (event) => {
                  if (!isMetaMaskError(event.reason)) return;
                  event.preventDefault();
                  event.stopImmediatePropagation();
                }, true);
              })();
            `}
          </Script>
        )}
        {children}
        <NavigationLoadingOverlay />
      </body>
    </html>
  );
}
