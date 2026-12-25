"use client";

import { useEffect } from "react";
import { initIosShell } from "@/lib/platformBridge";

export function IosShellInit() {
  useEffect(() => {
    initIosShell();
  }, []);

  return null;
}
