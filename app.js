/* Lunar de Melocotón · catálogo, cesta y pago
   - El catálogo (nombres y precios) está en catalogo.json. Para quitar un par agotado, borra su bloque allí.
   - El precio que se cobra lo calcula el servidor de pagos a partir de catalogo.json, nunca este archivo. */
"use strict";

// ---- Configuración ----------------------------------------------------------
// Client ID público de PayPal (modo Live). Vacío = la cesta funciona pero no se muestra el pago.
const PAYPAL_CLIENT_ID = "";
// Dirección del servidor de pagos (Cloudflare Worker), p. ej. "https://lunar-pagos.tunombre.workers.dev"
const API_PAGOS = "";
// Estas cifras solo se usan para MOSTRAR la cesta; el servidor aplica las suyas.
const ENVIO = 4.50, ENVIO_GRATIS_DESDE = 25, MAX_POR_MODELO = 3;
// -----------------------------------------------------------------------------

const V = "https://www.vinted.es/items/";
const cols = { todas: "Todas", aros: "Aros", lagrimas: "Lágrimas", filigrana: "Filigrana dorada", color: "Color y lazo", tirantes: "Tirantes" };
// Enlace a Vinted: el campo "vid" o, si el id es numérico, el propio id.
const vintedDe = x => x.vid || (/^\d+$/.test(x.id) ? x.id : "");
const $ = id => document.getElementById(id);
const eur = n => n.toFixed(2).replace(".", ",") + " €";
const esc = t => String(t).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const pagoActivo = !!(PAYPAL_CLIENT_ID && API_PAGOS);

let piezas = [];
let stock = {};   // pares disponibles por id
const queda = id => (stock[id] ?? 0);
const maxDe = id => Math.min(MAX_POR_MODELO, queda(id));
let cesta = {};
let nota = "";
const grid = $("grid"), filtros = $("filtros");

function guarda() { try { localStorage.setItem("lunar-cesta", JSON.stringify(cesta)); } catch (e) {} }
function enCesta(id) { return !!cesta[id]; }
function filtroActual() { const b = filtros.querySelector('[aria-pressed="true"]'); return b ? b.dataset.f : "todas"; }

function pintaFiltros() {
  filtros.innerHTML = Object.entries(cols).map(([k, v]) => {
    const n = k === "todas" ? piezas.length : piezas.filter(x => x.c === k).length;
    return `<button type="button" id="f-${k}" data-f="${k}" aria-pressed="${k === "todas"}">${v}<span class="n">${n}</span></button>`;
  }).join("");
}
function pinta(f) {
  grid.innerHTML = piezas.map((x, i) => ({ ...x, i })).filter(x => f === "todas" || x.c === f).map(x => `
    <article class="card">
      <div class="foto">
        <img class="a" src="img/${esc(x.id)}-1.webp?v=5" alt="${x.c === "tirantes" ? "" : "Pendientes de flamenca "}${esc(x.n)}" loading="lazy">
        ${x.b ? `<img class="b" src="img/${esc(x.id)}-2.webp?v=5" alt="" loading="lazy">` : ""}
        <span class="ref">REF. ${String(x.i + 1).padStart(3, "0")}</span>
        ${x.v ? `<span class="colores">${esc(x.v)}</span>` : ""}
        ${queda(x.id) === 0 ? '<span class="aviso-stock agotado">Agotado</span>' : queda(x.id) === 1 ? '<span class="aviso-stock">Última unidad</span>' : ""}
      </div>
      <div class="info">
        <div><h3>${esc(x.n)}</h3><span class="col">${cols[x.c] || ""}</span></div>
        <span class="precio">${eur(x.p)}</span>
      </div>
      <div class="acciones">
        ${queda(x.id) === 0
          ? '<button type="button" class="btn-cesta" disabled>Agotado</button>'
          : `<button type="button" class="btn-cesta${enCesta(x.id) ? " en" : ""}" data-add="${esc(x.id)}">${enCesta(x.id) ? "En la cesta ✓" : "Añadir a la cesta"}</button>`}
        ${vintedDe(x) ? `<a class="comprar" href="${V}${encodeURIComponent(vintedDe(x))}" target="_blank" rel="noopener">o en Vinted ↗</a>` : ""}
      </div>
    </article>`).join("");
}

function cuentas() {
  const lineas = Object.entries(cesta).map(([id, q]) => ({ ...piezas.find(p => p.id === id), q }));
  const sub = lineas.reduce((t, l) => t + l.p * l.q, 0);
  const env = sub === 0 || sub >= ENVIO_GRATIS_DESDE ? 0 : ENVIO;
  return { lineas, sub, env, total: sub + env, n: lineas.reduce((t, l) => t + l.q, 0) };
}
function refresca() {
  guarda();
  $("cesta-n").textContent = cuentas().n;
  pinta(filtroActual());
  if (!$("cesta").hidden) pintaCesta();
}
function abre() { $("cesta").hidden = false; $("velo").hidden = false; $("cesta-abrir").setAttribute("aria-expanded", "true"); pintaCesta(); $("cesta-cerrar").focus(); }
function cierra() { $("cesta").hidden = true; $("velo").hidden = true; $("cesta-abrir").setAttribute("aria-expanded", "false"); }

function pintaCesta() {
  const c = cuentas(), cuerpo = $("cesta-cuerpo");
  if (!c.lineas.length) { cuerpo.innerHTML = '<p class="vacia">Tu cesta está vacía.<br>Elige un par de la colección.</p>'; return; }
  const falta = ENVIO_GRATIS_DESDE - c.sub;
  cuerpo.innerHTML = c.lineas.map(l => `
    <div class="linea-cesta">
      <img src="img/${esc(l.id)}-1.webp?v=5" alt="">
      <div><b>${esc(l.n)}</b>
        <span class="cant"><button type="button" data-menos="${esc(l.id)}" aria-label="Quitar uno de ${esc(l.n)}">−</button><span>${l.q}</span><button type="button" data-mas="${esc(l.id)}" aria-label="Añadir otro ${esc(l.n)}" ${l.q >= maxDe(l.id) ? "disabled" : ""}>+</button>
        <button type="button" class="quitar" data-quitar="${esc(l.id)}">quitar</button></span>
      </div>
      <span class="imp">${eur(l.p * l.q)}</span>
    </div>`).join("") + `
    <div class="totales">
      <div><span>Pendientes</span><span>${eur(c.sub)}</span></div>
      <div><span>Envío a España</span><span>${c.env ? eur(c.env) : "Gratis"}</span></div>
      <div class="total"><span>Total</span><span>${eur(c.total)}</span></div>
    </div>
    <div class="aviso-envio">${falta > 0 ? `Te faltan <b>${eur(falta)}</b> para el envío gratis.` : "¡Tienes el envío gratis!"}
      <div class="barra"><i style="width:${Math.min(100, c.sub / ENVIO_GRATIS_DESDE * 100)}%"></i></div></div>
    <div class="nota"><label for="nota-pedido">Nota para el pedido (color que prefieres, fecha del evento…)</label>
      <textarea id="nota-pedido" maxlength="100"></textarea></div>
    ${pagoActivo ? '<div id="paypal-botones"></div><div id="pago-error" role="alert"></div>' : '<p class="pago-pendiente">El pago con tarjeta estará disponible muy pronto. Mientras tanto, puedes comprar cada par en Vinted.</p>'}
    <p class="legal-mini">Al pagar aceptas las <a href="condiciones.html">condiciones de venta</a>. Envío solo a España.</p>`;
  $("nota-pedido").value = nota;
  $("nota-pedido").addEventListener("input", e => { nota = e.target.value; });
  if (pagoActivo) montaPayPal();
}

// ---- Pago: el servidor crea y cobra el pedido con sus propios precios ----
let sdk = null;
function cargaSDK() {
  if (sdk) return sdk;
  sdk = new Promise((ok, ko) => {
    const s = document.createElement("script");
    s.src = "https://www.paypal.com/sdk/js?client-id=" + encodeURIComponent(PAYPAL_CLIENT_ID) + "&currency=EUR&locale=es_ES&components=buttons&enable-funding=card";
    s.onload = ok; s.onerror = ko; document.head.appendChild(s);
  });
  return sdk;
}
function errorPago(msg) { const e = $("pago-error"); if (e) e.innerHTML = `<p class="pago-pendiente">${esc(msg)}</p>`; }
async function llamaServidor(ruta, datos) {
  const r = await fetch(API_PAGOS.replace(/\/$/, "") + ruta, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(datos || {})
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || "No se ha podido completar el pago.");
  return j;
}
function montaPayPal() {
  cargaSDK().then(() => {
    const cont = $("paypal-botones"); if (!cont) return;
    cont.innerHTML = "";
    paypal.Buttons({
      style: { layout: "vertical", color: "gold", shape: "pill", label: "pay" },
      createOrder: () => {
        errorPago("");
        const items = Object.entries(cesta).map(([id, q]) => ({ id, q }));
        return llamaServidor("/orden", { items, nota }).then(d => d.id)
          .catch(e => { errorPago(e.message); actualizaStock(); throw e; });
      },
      onShippingAddressChange: (data, actions) => {
        if (data.shippingAddress && data.shippingAddress.countryCode !== "ES") return actions.reject(data.errors.COUNTRY_ERROR);
      },
      onApprove: data => llamaServidor("/capturar", { id: data.orderID }).then(det => {
        cesta = {}; nota = ""; guarda(); $("cesta-n").textContent = "0"; pinta(filtroActual());
        $("cesta-cuerpo").innerHTML = `<div class="gracias"><h3>¡Gracias${det.nombre ? ", " + esc(det.nombre) : ""}!</h3>
          <p>Tu pedido está pagado. Te llegará un correo de PayPal con el justificante y te enviaré los pendientes en uno o dos días laborables.</p>
          <p class="legal-mini">Referencia: ${esc(det.id)}</p></div>`;
      }).then(actualizaStock).catch(e => { errorPago(e.message); actualizaStock(); }),
      onError: () => errorPago("No se ha podido completar el pago. Revisa los datos de la tarjeta o inténtalo de nuevo en unos minutos.")
    }).render("#paypal-botones");
  }).catch(() => {
    const cont = $("paypal-botones");
    if (cont) cont.outerHTML = '<p class="pago-pendiente">No se ha podido cargar el pago. Recarga la página o compra el par en Vinted.</p>';
  });
}

// ---- Eventos ----
filtros.addEventListener("click", e => {
  const b = e.target.closest("button"); if (!b) return;
  filtros.querySelectorAll("button").forEach(o => o.setAttribute("aria-pressed", o === b));
  pinta(b.dataset.f);
});
grid.addEventListener("click", e => {
  const b = e.target.closest("[data-add]"); if (!b) return;
  if (!cesta[b.dataset.add] && queda(b.dataset.add) > 0) cesta[b.dataset.add] = 1;
  refresca(); abre();
});
$("cesta-cuerpo").addEventListener("click", e => {
  const t = e.target.closest("button"); if (!t) return;
  if (t.dataset.mas) cesta[t.dataset.mas] = Math.min(maxDe(t.dataset.mas), cesta[t.dataset.mas] + 1);
  else if (t.dataset.menos) { cesta[t.dataset.menos]--; if (cesta[t.dataset.menos] <= 0) delete cesta[t.dataset.menos]; }
  else if (t.dataset.quitar) delete cesta[t.dataset.quitar];
  else return;
  refresca();
});
$("cesta-abrir").addEventListener("click", abre);
$("cesta-cerrar").addEventListener("click", cierra);
$("velo").addEventListener("click", cierra);
document.addEventListener("keydown", e => { if (e.key === "Escape" && !$("cesta").hidden) cierra(); });

// ---- Stock: el servidor sabe lo vendido por la web ----
function ajustaCesta() {
  for (const id in cesta) {
    const q = Number(cesta[id]);
    if (!piezas.find(p => p.id === id) || !Number.isInteger(q) || q < 1 || maxDe(id) < 1) delete cesta[id];
    else cesta[id] = Math.min(q, maxDe(id));
  }
}
function actualizaStock() {
  if (!API_PAGOS) return;
  fetch(API_PAGOS.replace(/\/$/, "") + "/stock")
    .then(r => r.ok ? r.json() : Promise.reject())
    .then(d => { if (d && d.stock) { stock = { ...stock, ...d.stock }; ajustaCesta(); guarda(); $("cesta-n").textContent = cuentas().n; pinta(filtroActual()); if (!$("cesta").hidden) pintaCesta(); } })
    .catch(() => {});
}

// ---- Arranque ----
fetch("catalogo.json?v=" + Date.now().toString().slice(0, -5))
  .then(r => r.json())
  .then(d => {
    piezas = Array.isArray(d.piezas) ? d.piezas : [];
    stock = Object.fromEntries(piezas.map(p => [p.id, Number.isInteger(p.u) ? p.u : 1]));
    try { cesta = JSON.parse(localStorage.getItem("lunar-cesta") || "{}") || {}; } catch (e) { cesta = {}; }
    ajustaCesta();
    pintaFiltros(); pinta("todas");
    $("cesta-n").textContent = cuentas().n;
    actualizaStock();
  })
  .catch(() => { grid.innerHTML = '<p class="vacia">No se ha podido cargar la colección. Recarga la página.</p>'; });
