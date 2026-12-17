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
  /** Segunda línea opcional de un servicio disponible (p. ej. «Telegram / ntfy»); vacía si no hay. */
  detalle?: string;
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
  /** Aviso breve que destella cuando el «paquete» animado queda aprobado (decorativo). */
  aprobadoPorTi: string;
}

/**
 * Longitud aproximada de una curva de Bézier cúbica (suma de 40 tramos rectos). Sirve para saber en qué fracción
 * del recorrido está la parada en JHesclusa sin medir en el navegador (así también funciona en el servidor).
 */
function longitudBezier(p0: number[], p1: number[], p2: number[], p3: number[]) {
  let total = 0;
  let previo = p0;
  for (let k = 1; k <= 40; k++) {
    const t = k / 40;
    const u = 1 - t;
    const punto = [0, 1].map(
      (j) =>
        u * u * u * (p0[j] ?? 0) +
        3 * u * u * t * (p1[j] ?? 0) +
        3 * u * t * t * (p2[j] ?? 0) +
        t * t * t * (p3[j] ?? 0),
    );
    total += Math.hypot((punto[0] ?? 0) - (previo[0] ?? 0), (punto[1] ?? 0) - (previo[1] ?? 0));
    previo = punto;
  }
  return total;
}

/**
 * «Paquete» animado (decorativo): sale del agente, pasa por el servidor MCP, baja a JHesclusa y SE QUEDA QUIETO
 * un momento (la revisión y la aprobación); después sube y sigue hasta el servicio. Ciclo de 7 s: del 38 % al 56 %
 * del tiempo está parado, que es justo cuando el CSS ilumina JHesclusa y enseña «✓ aprobado».
 */
function Paquete(p: {
  cy: number;
  yPanel: number;
  yDestino: number;
  clase: string;
  retraso: number;
}) {
  const { cy, yPanel, yDestino } = p;
  const abajo = yPanel + 14;
  const camino = `M162 ${cy} L255 ${cy} L255 ${abajo} L325 ${abajo} L325 ${cy} L377 ${cy} C 460 ${cy}, 460 ${yDestino}, 538 ${yDestino}`;
  const hastaParada = 93 + (abajo - cy);
  const total =
    hastaParada +
    70 +
    (abajo - cy) +
    52 +
    longitudBezier([377, cy], [460, cy], [460, yDestino], [538, yDestino]);
  const f = Math.min(0.95, hastaParada / total).toFixed(3);
  return (
    <g className={`diagrama-paquete ${p.clase}`} aria-hidden="true">
      <circle className="estela" r="9" />
      <circle className="nucleo" r="4.5" />
      <animateMotion
        dur="7s"
        // Inicio NEGATIVO: el paquete ya va «en marcha» al cargar. Con un retraso positivo se quedaba quieto en la
        // esquina del esquema (0,0) hasta arrancar.
        begin={`${-p.retraso}s`}
        repeatCount="indefinite"
        path={camino}
        calcMode="linear"
        keyTimes="0;0.38;0.56;1"
        keyPoints={`0;${f};${f};1`}
      />
    </g>
  );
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
                y={s.pronto || s.detalle ? yc - 2 : yc + 5}
                textAnchor="middle"
                fill={s.pronto ? "var(--muted)" : "var(--text)"}
                fontSize="15"
              >
                {s.nombre}
              </text>
              {(s.pronto || s.detalle) && (
                <text x="645" y={yc + 17} textAnchor="middle" fill="var(--muted)" fontSize="12">
                  {s.pronto || s.detalle}
                </text>
              )}
            </g>
          </g>
        );
      })}
      {/* Animación decorativa (doc 35, 2026-12-17): halo en JHesclusa, «✓ aprobado» y dos paquetes hacia los
          dos primeros servicios disponibles. Con «menos movimiento» el CSS los oculta. */}
      <rect
        className="diagrama-halo"
        x="174"
        y={yPanel - 6}
        width="232"
        height="92"
        rx="16"
        aria-hidden="true"
      />
      <text className="diagrama-aprobado" x="410" y={yPanel + 20} fontSize="13" aria-hidden="true">
        {p.aprobadoPorTi}
      </text>
      {servicios
        .map((s, i) => ({ s, yc: y0 + i * (alto + hueco) + alto / 2 }))
        .filter((x) => !x.s.pronto)
        .slice(0, 2)
        .map((x, n) => (
          <Paquete
            key={x.s.nombre}
            cy={cy}
            yPanel={yPanel}
            yDestino={x.yc}
            clase={n === 0 ? "p1" : "p2"}
            retraso={n * 3.5}
          />
        ))}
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
