/**
 * Esquema del flujo como SVG propio (sin imágenes externas, con los colores de los tokens y con título y
 * descripción para lectores de pantalla). El recorrido real: el agente usa un servidor MCP; el servidor
 * propone la acción a JHesclusa; la persona revisa, edita, programa y aprueba; y solo entonces el servidor
 * MCP la envía al servicio de destino. Los servicios que aún no existen llevan borde discontinuo y «Próximamente».
 */
interface Servicio {
  nombre: string;
  /** Texto de «Próximamente» si el servicio aún no existe; vacío si está disponible. */
  pronto: string;
}

interface Props {
  titulo: string;
  descripcion: string;
  agente: string;
  servidor: string;
  panel: string;
  panelDetalle: string;
  propone: string;
  aprobado: string;
  servicios: Servicio[];
  pie: string;
}

/**
 * Destello por pieza: cada caja del esquema se ilumina POR SEPARADO al pasar el ratón. Una sola definición de
 * degradado radial (`#destello-g`) sirve a todas; al mover el puntero movemos su centro (cx, cy) a la posición
 * del ratón en coordenadas del SVG, y el CSS (`.nodo-esquema:hover .destello`) solo muestra el destello de la
 * caja que está bajo el puntero. Con `pointer-events: none` el destello nunca estorba al ratón.
 */
function moverDestello(e: React.PointerEvent<SVGSVGElement>) {
  const svg = e.currentTarget;
  const g = svg.querySelector("#destello-g");
  const m = svg.getScreenCTM();
  if (!g || !m) return;
  const punto = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
  g.setAttribute("cx", String(punto.x));
  g.setAttribute("cy", String(punto.y));
}

/** Rectángulo de destello que se superpone a una caja (misma geometría). */
function Destello(p: { x: number; y: number; w: number; h: number }) {
  return (
    <rect
      className="destello"
      x={p.x}
      y={p.y}
      width={p.w}
      height={p.h}
      rx={12}
      fill="url(#destello-g)"
      pointerEvents="none"
    />
  );
}

export function DiagramaFlujo(p: Props) {
  const { servicios } = p;
  const alto = 64;
  const hueco = 14;
  const total = servicios.length * alto + (servicios.length - 1) * hueco;
  const y0 = 20;
  const cy = y0 + total / 2 - 40;
  const yPanel = cy + 35 + 56;
  const vbAlto = Math.max(y0 + total, yPanel + 80) + 40;
  const caja = { rx: 12, fill: "var(--surface)", strokeWidth: 1.5 };
  const flecha = { stroke: "var(--muted)", strokeWidth: 2, markerEnd: "url(#flecha)" };
  return (
    <svg
      className="sitio-diagrama"
      viewBox={`0 0 760 ${vbAlto}`}
      role="img"
      aria-labelledby="diag-t"
      aria-describedby="diag-d"
      onPointerMove={moverDestello}
    >
      <title id="diag-t">{p.titulo}</title>
      <desc id="diag-d">{p.descripcion}</desc>
      <defs>
        <marker
          id="flecha"
          viewBox="0 0 10 10"
          refX="9"
          refY="5"
          markerWidth="7"
          markerHeight="7"
          orient="auto"
        >
          <path d="M0 0 L10 5 L0 10 z" fill="var(--muted)" />
        </marker>
        <radialGradient id="destello-g" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="110">
          <stop offset="0" stopColor="var(--accent)" stopOpacity="0.6" />
          <stop offset="1" stopColor="var(--accent)" stopOpacity="0" />
        </radialGradient>
      </defs>
      <g className="nodo-esquema">
        <rect
          className="caja-esquema"
          x="10"
          y={cy - 35}
          width="150"
          height="70"
          {...caja}
          stroke="var(--border-strong)"
        />
        <Destello x={10} y={cy - 35} w={150} h={70} />
        <text x="85" y={cy + 5} textAnchor="middle" fill="var(--text)" fontSize="15">
          {p.agente}
        </text>
      </g>
      <line x1="162" y1={cy} x2="203" y2={cy} {...flecha} />
      <g className="nodo-esquema">
        <rect
          className="caja-esquema"
          x="205"
          y={cy - 35}
          width="170"
          height="70"
          {...caja}
          stroke="var(--border-strong)"
        />
        <Destello x={205} y={cy - 35} w={170} h={70} />
        <text x="290" y={cy + 5} textAnchor="middle" fill="var(--text)" fontSize="15">
          {p.servidor}
        </text>
      </g>
      <line x1="255" y1={cy + 37} x2="255" y2={yPanel - 2} {...flecha} />
      <text x="247" y={cy + 62} textAnchor="end" fill="var(--muted)" fontSize="12">
        {p.propone}
      </text>
      <line x1="325" y1={yPanel - 2} x2="325" y2={cy + 37} {...flecha} />
      <text x="333" y={cy + 62} textAnchor="start" fill="var(--muted)" fontSize="12">
        {p.aprobado}
      </text>
      <g className="nodo-esquema">
        <rect
          className="caja-esquema"
          x="180"
          y={yPanel}
          width="220"
          height="80"
          rx="12"
          fill="var(--surface)"
          stroke="var(--accent)"
          strokeWidth={2.5}
        />
        <text
          x="290"
          y={yPanel + 33}
          textAnchor="middle"
          fill="var(--text)"
          fontSize="16"
          fontWeight="700"
        >
          {p.panel}
        </text>
        <text x="290" y={yPanel + 56} textAnchor="middle" fill="var(--muted)" fontSize="12">
          {p.panelDetalle}
        </text>
        <Destello x={180} y={yPanel} w={220} h={80} />
      </g>
      {servicios.map((s, i) => {
        const y = y0 + i * (alto + hueco);
        const yc = y + alto / 2;
        return (
          <g key={s.nombre}>
            <path
              d={`M377 ${cy} C 460 ${cy}, 460 ${yc}, 538 ${yc}`}
              fill="none"
              stroke="var(--muted)"
              strokeWidth="2"
              strokeDasharray={s.pronto ? "5 5" : undefined}
              markerEnd="url(#flecha)"
            />
            <g className="nodo-esquema">
              <rect
                className="caja-esquema"
                x="540"
                y={y}
                width="210"
                height={alto}
                {...caja}
                stroke="var(--border-strong)"
                strokeDasharray={s.pronto ? "6 5" : undefined}
              />
              <Destello x={540} y={y} w={210} h={alto} />
              <text
                x="645"
                y={s.pronto ? yc - 2 : yc + 5}
                textAnchor="middle"
                fill={s.pronto ? "var(--muted)" : "var(--text)"}
                fontSize="15"
              >
                {s.nombre}
              </text>
              {s.pronto && (
                <text x="645" y={yc + 17} textAnchor="middle" fill="var(--muted)" fontSize="12">
                  {s.pronto}
                </text>
              )}
            </g>
          </g>
        );
      })}
      <text
        x="380"
        y={vbAlto - 10}
        textAnchor="middle"
        fill="color-mix(in srgb, var(--text) 75%, var(--muted))"
        fontSize="13"
      >
        {p.pie}
      </text>
    </svg>
  );
}
