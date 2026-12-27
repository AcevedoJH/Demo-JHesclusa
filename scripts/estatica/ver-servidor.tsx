/**
 * `/servers/view?id=…`: only exists in the static export (see `scripts/exportar-demo.mjs`, which copies this file into
 * the temporary build). It shows the page of a server that the visitor has added, which has no page built in advance.
 */
"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { PaginaServidor } from "@/componentes/servidores/PaginaServidor";

function Contenido() {
  const id = useSearchParams()?.get("id") ?? "";
  return <PaginaServidor key={id} id={id} />;
}

export default function PaginaDeUnServidorAnadido() {
  return (
    <Suspense fallback={<p className="muted">…</p>}>
      <Contenido />
    </Suspense>
  );
}
