"use client";

/**
 * Avisos emergentes («toast»). Cualquier componente puede mostrar uno con
 * const avisar = useAviso(); avisar("Texto"). Se anuncian con role="status"
 * para que los lectores de pantalla los lean sin interrumpir.
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";

interface Aviso {
  id: number;
  texto: string;
}

const ContextoAvisos = createContext<((texto: string) => void) | null>(null);

/** Duración de cada aviso en pantalla (milisegundos). */
const DURACION_MS = 2600;
let contador = 0; // genera identificadores únicos para cada aviso

export function ProveedorAvisos({ children }: { children: ReactNode }) {
  const [avisos, setAvisos] = useState<Aviso[]>([]);
  // Temporizadores pendientes: se cancelan al desmontar para no tocar el estado de un componente que ya no existe
  // (en las pruebas, un temporizador que salta con el navegador simulado ya cerrado da «window is not defined»).
  const temporizadores = useRef(new Set<ReturnType<typeof setTimeout>>());

  useEffect(() => {
    const pendientes = temporizadores.current;
    return () => {
      pendientes.forEach(clearTimeout);
      pendientes.clear();
    };
  }, []);

  const avisar = useCallback((texto: string) => {
    const id = ++contador;
    setAvisos((actuales) => [...actuales, { id, texto }]);
    // Pasado el tiempo, se quita ese aviso.
    const t = setTimeout(() => {
      temporizadores.current.delete(t);
      setAvisos((actuales) => actuales.filter((a) => a.id !== id));
    }, DURACION_MS);
    temporizadores.current.add(t);
  }, []);

  return (
    <ContextoAvisos.Provider value={avisar}>
      {children}
      {avisos.map((a) => (
        <div key={a.id} className="toast" role="status">
          {a.texto}
        </div>
      ))}
    </ContextoAvisos.Provider>
  );
}

/** Devuelve la función para mostrar un aviso. */
export function useAviso() {
  const avisar = useContext(ContextoAvisos);
  if (!avisar) throw new Error("useAviso debe usarse dentro de <ProveedorAvisos>");
  return avisar;
}
