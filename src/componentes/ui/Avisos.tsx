"use client";

/**
 * Pop-up notices ("toast"). Any component can show one with
 * const avisar = useAviso(); avisar("Text"). They are announced with role="status"
 * so screen readers read them without interrupting.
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

/** How long each notice stays on screen (milliseconds). */
const DURACION_MS = 2600;
let contador = 0; // generates unique identifiers for each notice

export function ProveedorAvisos({ children }: { children: ReactNode }) {
  const [avisos, setAvisos] = useState<Aviso[]>([]);
  // Pending timers: they are cancelled on unmounting so as not to touch the state of a component that no longer exists
  // (in tests, a timer firing with the simulated browser already closed gives "window is not defined").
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
    // After the time, that notice is removed.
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

/** Returns the function to show a notice. */
export function useAviso() {
  const avisar = useContext(ContextoAvisos);
  if (!avisar) throw new Error("useAviso debe usarse dentro de <ProveedorAvisos>");
  return avisar;
}
