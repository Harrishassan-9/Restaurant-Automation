"use client";

import { Copy, Download, ExternalLink, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toaster";

export function PosterActions({ url, svg }: { url: string; svg: string }) {
  const download = () => {
    const blob = new Blob([svg], { type: "image/svg+xml" });
    const href = URL.createObjectURL(blob);
    const a = Object.assign(document.createElement("a"), { href, download: "regulars-qr.svg" });
    a.click();
    URL.revokeObjectURL(href);
  };

  return (
    <div className="flex flex-wrap gap-2">
      <Button
        variant="ghost"
        size="sm"
        onClick={async () => {
          await navigator.clipboard.writeText(url);
          toast.success("Link copied");
        }}
      >
        <Copy className="size-3.5" /> Copy link
      </Button>
      <Button asChild variant="ghost" size="sm">
        <a href={url} target="_blank" rel="noreferrer">
          <ExternalLink className="size-3.5" /> Open guest page
        </a>
      </Button>
      <Button variant="secondary" size="sm" onClick={download}>
        <Download className="size-3.5" /> QR (SVG)
      </Button>
      <Button size="sm" onClick={() => window.print()}>
        <Printer className="size-3.5" /> Print poster
      </Button>
    </div>
  );
}
