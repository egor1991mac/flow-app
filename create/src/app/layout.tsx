import { ApolloProvider } from "@/lib/apollo/client";

import type { Metadata } from "next";
import type { FC, ReactNode } from "react";

import "./globals.css";

interface RootLayoutProps {
  children: ReactNode;
}

export const metadata: Metadata = {
  title: "flow — новая задача",
  description: "Создание окружения задачи REALT: intake из YouTrack, гриллинг, worktree или ветка",
};

const RootLayout: FC<RootLayoutProps> = ({ children }) => (
  <html lang="ru">
    <body>
      <ApolloProvider>{children}</ApolloProvider>
    </body>
  </html>
);

export default RootLayout;