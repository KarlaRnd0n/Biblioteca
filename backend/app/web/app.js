// Biblioteca Inadaptados: front sin build ni frameworks.
// Solo usa lo que describe docs/contrato-api.md, con rutas relativas.

'use strict';

const POR_PAGINA = 10;
const CLAVE_TOKEN = 'biblioteca_token';
const CLAVE_CORREO = 'biblioteca_correo';

const estado = {
  autores: [],
  editoriales: [],
  pagina: 0,
  autor_filtro: '',
  pagina_panel: 0,
  libros_panel: [],
  editando_id: null,
  libro_a_borrar: null,
  pendiente_editar: null,
  vista: null,
};

let turno_catalogo = 0;
let turno_panel = 0;
let temporizador_aviso = null;

const $ = (id) => document.getElementById(id);

// ---------- Llamadas a la API ----------

function token_guardado() {
  return sessionStorage.getItem(CLAVE_TOKEN);
}

// Devuelve { ok, status, datos }. Si la red falla, status es 0 y datos.detail explica el problema.
async function pedir(metodo, ruta, { json, formulario, con_token } = {}) {
  const opciones = { method: metodo, headers: {} };
  if (json !== undefined) {
    opciones.headers['Content-Type'] = 'application/json';
    opciones.body = JSON.stringify(json);
  }
  if (formulario) {
    opciones.body = new URLSearchParams(formulario); // application/x-www-form-urlencoded
  }
  if (con_token) {
    const token = token_guardado();
    if (token) opciones.headers['Authorization'] = 'Bearer ' + token;
  }
  let respuesta;
  try {
    respuesta = await fetch(ruta, opciones);
  } catch (error) {
    return { ok: false, status: 0, datos: { detail: 'No se pudo conectar con la API. Revisa que el servidor esté encendido.' } };
  }
  let datos = null;
  if (respuesta.status !== 204) {
    try { datos = await respuesta.json(); } catch (error) { datos = null; }
  }
  if (!respuesta.ok && (!datos || datos.detail === undefined)) {
    datos = { detail: 'La API respondió ' + respuesta.status + ' sin explicación.' };
  }
  return { ok: respuesta.ok, status: respuesta.status, datos };
}

// detail es texto en 400/401/404/409 y una lista de Pydantic en 422.
function texto_de_error(datos) {
  const detalle = datos && datos.detail;
  if (typeof detalle === 'string') return detalle;
  if (Array.isArray(detalle)) {
    return detalle.map((d) => {
      const campo = Array.isArray(d.loc) ? d.loc[d.loc.length - 1] : '';
      return (campo ? campo + ': ' : '') + limpiar_msg(d.msg);
    }).join(' · ');
  }
  return 'Ocurrió un error inesperado.';
}

function limpiar_msg(msg) {
  return String(msg || '').replace(/^Value error, /, '');
}

// Traduce el 422 de POST/PUT /libros a un mensaje por campo.
const CAMPO_DEL_FORMULARIO = { nombre: 'nombre', autor_id: 'autor', editorial_id: 'editorial' };

function traducir_422(detalle) {
  const por_campo = {};
  const sueltos = [];
  (Array.isArray(detalle) ? detalle : []).forEach((d) => {
    const campo = CAMPO_DEL_FORMULARIO[d.loc && d.loc[1]];
    const msg = d.msg || '';
    if (!campo) { sueltos.push(limpiar_msg(msg)); return; }
    if (por_campo[campo]) return;
    if (d.type === 'missing') {
      por_campo[campo] = { nombre: 'Escribe el nombre del libro.', autor: 'Elige un autor de la lista.', editorial: 'Elige una editorial de la lista.' }[campo];
    } else if (msg.includes('at least 1 character')) {
      por_campo[campo] = 'Escribe el nombre del libro.';
    } else if (msg.includes('at most 200')) {
      por_campo[campo] = 'El nombre no puede pasar de 200 caracteres.';
    } else if (msg.includes('greater than or equal to 1')) {
      por_campo[campo] = 'Elige un autor de la lista.';
    } else {
      por_campo[campo] = limpiar_msg(msg); // p. ej. «El nombre no puede ser solo espacios»
    }
  });
  return { por_campo, sueltos };
}

// ---------- Utilidades de pantalla ----------

function mostrar(elemento, visible) {
  elemento.hidden = !visible;
}

function poner_error(elemento, texto) {
  elemento.textContent = texto || '';
  mostrar(elemento, !!texto);
}

function poner_error_campo(entrada, aviso, texto) {
  poner_error(aviso, texto);
  if (texto) entrada.setAttribute('aria-invalid', 'true');
  else entrada.removeAttribute('aria-invalid');
}

function avisar(texto) {
  clearTimeout(temporizador_aviso);
  $('toast-texto').textContent = texto;
  mostrar($('toast'), true);
  temporizador_aviso = setTimeout(() => mostrar($('toast'), false), 3200);
}

function nombre_autor(id) {
  const autor = estado.autores.find((a) => a.id === id);
  return autor ? autor.nombre : '—';
}

function nombre_editorial(id) {
  const editorial = estado.editoriales.find((e) => e.id === id);
  return editorial ? editorial.nombre : '—';
}

function llenar_select(select, lista, primera) {
  const valor = select.value;
  select.replaceChildren(new Option(primera, ''));
  lista.forEach((elemento) => select.add(new Option(elemento.nombre, String(elemento.id))));
  select.value = lista.some((e) => String(e.id) === valor) ? valor : '';
}

function crear_svg_flecha() {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('width', '20');
  svg.setAttribute('height', '20');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', '#3b3226');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  const trazo = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  trazo.setAttribute('d', 'm9 6 6 6-6 6');
  svg.appendChild(trazo);
  return svg;
}

function elemento(etiqueta, clase, texto) {
  const nodo = document.createElement(etiqueta);
  if (clase) nodo.className = clase;
  if (texto !== undefined) nodo.textContent = texto;
  return nodo;
}

// ---------- Sesión ----------

function hay_sesion() {
  return !!token_guardado();
}

function actualizar_navegacion() {
  const con_sesion = hay_sesion();
  mostrar($('nav-panel'), con_sesion);
  mostrar($('nav-salir'), con_sesion);
  mostrar($('nav-login'), !con_sesion);
  document.querySelectorAll('.solo-sesion').forEach((nodo) => mostrar(nodo, con_sesion));
  const activo = { catalogo: 'nav-catalogo', detalle: 'nav-catalogo', panel: 'nav-panel', login: 'nav-login' }[estado.vista];
  ['nav-catalogo', 'nav-panel', 'nav-login'].forEach((id) => {
    if (id === activo) $(id).setAttribute('aria-current', 'page');
    else $(id).removeAttribute('aria-current');
  });
}

function cerrar_sesion_local() {
  sessionStorage.removeItem(CLAVE_TOKEN);
  sessionStorage.removeItem(CLAVE_CORREO);
}

// La API respondió 401 en una ruta 🔒: se vuelve a iniciar sesión con el aviso.
function sesion_vencida(datos) {
  cerrar_sesion_local();
  cerrar_dialogos();
  cerrar_formulario();
  $('login-vencida-detalle').textContent = texto_de_error(datos);
  mostrar($('login-vencida'), true);
  if (location.hash === '#/login') mostrar_vista();
  else location.hash = '#/login';
}

// ---------- Autores y editoriales ----------

async function cargar_listas() {
  const [autores, editoriales] = await Promise.all([pedir('GET', '/autores'), pedir('GET', '/editoriales')]);
  const errores = [];
  if (autores.ok) estado.autores = autores.datos;
  else errores.push('Autores: ' + texto_de_error(autores.datos));
  if (editoriales.ok) estado.editoriales = editoriales.datos;
  else errores.push('Editoriales: ' + texto_de_error(editoriales.datos));

  llenar_select($('f-autor'), estado.autores, 'Todos los autores');
  $('f-autor').value = estado.autor_filtro;
  llenar_select($('f-aut'), estado.autores, 'Elige un autor');
  llenar_select($('f-edi'), estado.editoriales, 'Elige una editorial');
  poner_error($('e-autores'), errores.join(' · '));
}

// ---------- Catálogo ----------

async function cargar_catalogo() {
  const turno = ++turno_catalogo;
  ['cat-error', 'cat-vacio', 'cat-filtro-vacio', 'cat-fin', 'cat-lista'].forEach((id) => mostrar($(id), false));
  mostrar($('cat-cargando'), true);
  $('cat-anterior').disabled = true;
  $('cat-siguiente').disabled = true;
  $('cat-pagina-texto').textContent = 'Página ' + (estado.pagina + 1) + ' · cargando…';

  const parametros = new URLSearchParams({ skip: estado.pagina * POR_PAGINA, limit: POR_PAGINA });
  if (estado.autor_filtro) parametros.set('autor_id', estado.autor_filtro);
  const respuesta = await pedir('GET', '/libros?' + parametros);
  if (turno !== turno_catalogo) return; // llegó otra petición más nueva

  mostrar($('cat-cargando'), false);
  if (!respuesta.ok) {
    poner_error($('cat-error'), texto_de_error(respuesta.datos));
    mostrar($('cat-paginacion'), false);
    return;
  }

  const libros = respuesta.datos;
  const vacio_total = libros.length === 0 && estado.pagina === 0 && !estado.autor_filtro;
  const vacio_filtro = libros.length === 0 && estado.pagina === 0 && !!estado.autor_filtro;
  const fin = libros.length === 0 && estado.pagina > 0;

  mostrar($('cat-vacio'), vacio_total);
  mostrar($('cat-filtro-vacio'), vacio_filtro);
  $('cat-nombre-autor').textContent = nombre_autor(Number(estado.autor_filtro));
  mostrar($('cat-fin'), fin);
  mostrar($('cat-paginacion'), !vacio_total && !vacio_filtro);

  const lista = $('cat-lista');
  lista.replaceChildren(...libros.map((libro) => {
    const boton = elemento('button', 'tarjeta-libro');
    boton.type = 'button';
    boton.addEventListener('click', () => { location.hash = '#/libros/' + libro.id; });
    const textos = elemento('span', 'tarjeta-textos');
    textos.append(
      elemento('span', 'tarjeta-nombre', libro.nombre),
      elemento('span', 'tarjeta-meta', nombre_autor(libro.autor_id) + ' · ' + nombre_editorial(libro.editorial_id)),
    );
    boton.append(textos, elemento('span', 'tarjeta-id', 'ID ' + libro.id), crear_svg_flecha());
    const renglon = elemento('li');
    renglon.appendChild(boton);
    return renglon;
  }));
  mostrar(lista, libros.length > 0);

  const desde = estado.pagina * POR_PAGINA + 1;
  $('cat-pagina-texto').textContent = 'Página ' + (estado.pagina + 1) + ' · ' +
    (libros.length ? 'libros ' + desde + '–' + (desde + libros.length - 1) : 'sin libros');
  $('cat-anterior').disabled = estado.pagina === 0;
  $('cat-siguiente').disabled = libros.length < POR_PAGINA;
}

// ---------- Detalle ----------

async function cargar_detalle(libro_id) {
  ['det-ficha', 'det-404', 'det-error'].forEach((id) => mostrar($(id), false));
  mostrar($('det-cargando'), true);
  const respuesta = await pedir('GET', '/libros/' + encodeURIComponent(libro_id));
  mostrar($('det-cargando'), false);

  if (respuesta.status === 404) {
    $('det-404-id').textContent = libro_id;
    $('det-404-detalle').textContent = texto_de_error(respuesta.datos);
    mostrar($('det-404'), true);
    return;
  }
  if (!respuesta.ok) {
    poner_error($('det-error'), texto_de_error(respuesta.datos));
    return;
  }
  const libro = respuesta.datos;
  $('det-id').textContent = libro.id;
  $('t-libro').textContent = libro.nombre;
  $('det-autor').textContent = nombre_autor(libro.autor_id);
  $('det-editorial').textContent = nombre_editorial(libro.editorial_id);
  $('det-editar').onclick = () => {
    estado.pendiente_editar = libro; // se abre cuando el panel ya esté a la vista
    location.hash = '#/panel';
  };
  $('det-baja').onclick = () => abrir_confirmacion(libro);
  mostrar($('det-ficha'), true);
}

// ---------- Iniciar sesión ----------

function limpiar_login() {
  poner_error($('login-error'), '');
  poner_error_campo($('l-correo'), $('e-correo'), '');
  poner_error_campo($('l-pass'), $('e-pass'), '');
}

async function iniciar_sesion(evento) {
  evento.preventDefault();
  limpiar_login();
  const correo = $('l-correo').value.trim();
  const contrasena = $('l-pass').value;

  let falta = false;
  if (!correo) { poner_error_campo($('l-correo'), $('e-correo'), 'Escribe tu correo.'); falta = true; }
  else if (correo.indexOf('@') < 1) { poner_error_campo($('l-correo'), $('e-correo'), 'Revisa el correo: le falta la @.'); falta = true; }
  if (!contrasena) { poner_error_campo($('l-pass'), $('e-pass'), 'Escribe tu contraseña.'); falta = true; }
  if (falta) return;

  $('login-entrar').disabled = true;
  const respuesta = await pedir('POST', '/login', { formulario: { username: correo, password: contrasena } });
  $('login-entrar').disabled = false;

  if (!respuesta.ok) {
    poner_error($('login-error'), texto_de_error(respuesta.datos));
    return;
  }
  sessionStorage.setItem(CLAVE_TOKEN, respuesta.datos.access_token);
  sessionStorage.setItem(CLAVE_CORREO, correo);
  $('l-pass').value = '';
  mostrar($('login-vencida'), false);
  location.hash = '#/panel';
}

// ---------- Panel ----------

async function cargar_panel() {
  const turno = ++turno_panel;
  poner_error($('panel-error'), '');
  $('panel-anterior').disabled = true;
  $('panel-siguiente').disabled = true;
  const parametros = new URLSearchParams({ skip: estado.pagina_panel * POR_PAGINA, limit: POR_PAGINA });
  const respuesta = await pedir('GET', '/libros?' + parametros);
  if (turno !== turno_panel) return;

  if (!respuesta.ok) {
    $('panel-filas').replaceChildren();
    mostrar($('panel-vacio'), false);
    poner_error($('panel-error'), texto_de_error(respuesta.datos));
    return;
  }
  estado.libros_panel = respuesta.datos;
  pintar_tabla();
  $('panel-pagina-texto').textContent = 'Página ' + (estado.pagina_panel + 1);
  $('panel-anterior').disabled = estado.pagina_panel === 0;
  $('panel-siguiente').disabled = estado.libros_panel.length < POR_PAGINA;
}

function pintar_tabla() {
  const filas = estado.libros_panel.map((libro) => {
    const fila = elemento('tr');
    if (libro.id === estado.editando_id) fila.className = 'seleccionada';
    fila.append(
      elemento('td', '', String(libro.id)),
      elemento('td', '', libro.nombre),
      elemento('td', '', nombre_autor(libro.autor_id)),
      elemento('td', '', nombre_editorial(libro.editorial_id)),
    );
    const acciones = elemento('td');
    const editar = elemento('button', 'boton boton-secundario boton-chico', 'Editar');
    editar.type = 'button';
    editar.setAttribute('aria-label', 'Editar ' + libro.nombre);
    editar.addEventListener('click', () => abrir_formulario(libro));
    const baja = elemento('button', 'boton boton-peligro-contorno boton-chico', 'Dar de baja');
    baja.type = 'button';
    baja.setAttribute('aria-label', 'Dar de baja ' + libro.nombre);
    baja.addEventListener('click', () => abrir_confirmacion(libro));
    acciones.append(editar, baja);
    fila.appendChild(acciones);
    return fila;
  });
  $('panel-filas').replaceChildren(...filas);
  mostrar($('panel-vacio'), filas.length === 0 && estado.pagina_panel === 0);
}

function limpiar_errores_formulario() {
  poner_error($('form-error'), '');
  poner_error_campo($('f-nombre'), $('e-nombre'), '');
  poner_error_campo($('f-aut'), $('e-aut'), '');
  poner_error_campo($('f-edi'), $('e-edi'), '');
}

function abrir_formulario(libro) {
  estado.editando_id = libro ? libro.id : null;
  limpiar_errores_formulario();
  $('f-nombre').value = libro ? libro.nombre : '';
  $('f-aut').value = libro ? String(libro.autor_id) : '';
  $('f-edi').value = libro ? String(libro.editorial_id) : '';
  $('f-cuenta').textContent = $('f-nombre').value.length;
  $('t-form').textContent = libro ? 'Editar libro' : 'Dar de alta un libro';
  $('form-guardar').textContent = libro ? 'Guardar cambios' : 'Dar de alta';
  $('form-id').textContent = libro ? 'ID ' + libro.id : '';
  mostrar($('form-id'), !!libro);
  const formulario = $('form-libro');
  mostrar(formulario, true);
  pintar_tabla();
  formulario.scrollIntoView({ behavior: 'smooth', block: 'start' });
  setTimeout(() => $('f-nombre').focus({ preventScroll: true }), 250);
}

function cerrar_formulario() {
  estado.editando_id = null;
  limpiar_errores_formulario();
  mostrar($('form-libro'), false);
  pintar_tabla();
}

async function guardar_libro(evento) {
  evento.preventDefault();
  limpiar_errores_formulario();

  // Los campos vacíos no se mandan: la API responde 422 «Field required» y se muestra junto al campo.
  const cuerpo = { nombre: $('f-nombre').value };
  if ($('f-aut').value) cuerpo.autor_id = Number($('f-aut').value);
  if ($('f-edi').value) cuerpo.editorial_id = Number($('f-edi').value);

  const editando = estado.editando_id;
  $('form-guardar').disabled = true;
  const respuesta = editando === null
    ? await pedir('POST', '/libros', { json: cuerpo, con_token: true })
    : await pedir('PUT', '/libros/' + editando, { json: cuerpo, con_token: true });
  $('form-guardar').disabled = false;

  if (respuesta.ok) {
    cerrar_formulario();
    avisar(editando === null
      ? '«' + respuesta.datos.nombre + '» se dio de alta.'
      : 'Se guardaron los cambios de «' + respuesta.datos.nombre + '».');
    cargar_panel();
    return;
  }
  if (respuesta.status === 401) { sesion_vencida(respuesta.datos); return; }

  if (respuesta.status === 422 && Array.isArray(respuesta.datos.detail)) {
    const { por_campo, sueltos } = traducir_422(respuesta.datos.detail);
    poner_error_campo($('f-nombre'), $('e-nombre'), por_campo.nombre);
    poner_error_campo($('f-aut'), $('e-aut'), por_campo.autor);
    poner_error_campo($('f-edi'), $('e-edi'), por_campo.editorial);
    poner_error($('form-error'), ['No se guardó. Corrige los campos marcados.'].concat(sueltos).join(' '));
    return;
  }

  const detalle = texto_de_error(respuesta.datos);
  if (respuesta.status === 400) {
    // El texto exacto viene del contrato: «No existe un autor…» o «No existe una editorial…».
    const es_editorial = detalle.startsWith('No existe una editorial');
    const es_autor = detalle.startsWith('No existe un autor');
    if (es_autor) poner_error_campo($('f-aut'), $('e-aut'), 'Ese autor ya no existe. Elige otro.');
    if (es_editorial) poner_error_campo($('f-edi'), $('e-edi'), 'Esa editorial ya no existe. Elige otra.');
    alerta_formulario(
      es_editorial ? 'No se guardó: esa editorial ya no existe' : es_autor ? 'No se guardó: ese autor ya no existe' : 'No se guardó',
      detalle + (es_autor || es_editorial ? '. Actualizamos la lista; elige otra opción y guarda de nuevo.' : ''),
    );
    await cargar_listas();
    return;
  }
  alerta_formulario('No se guardó', detalle);
}

function alerta_formulario(titulo, texto) {
  const caja = $('form-error');
  caja.replaceChildren(elemento('strong', '', titulo), elemento('span', 'detalle-api', texto));
  mostrar(caja, true);
}

// ---------- Dar de baja ----------

function abrir_confirmacion(libro) {
  estado.libro_a_borrar = libro;
  $('confirm-nombre').textContent = libro.nombre;
  poner_error($('confirm-error'), '');
  $('confirm-si').disabled = false;
  mostrar($('dlg-confirmar'), true);
  $('confirm-cancelar').focus();
}

function cerrar_dialogos() {
  mostrar($('dlg-confirmar'), false);
  mostrar($('dlg-409'), false);
  estado.libro_a_borrar = null;
}

async function confirmar_baja() {
  const libro = estado.libro_a_borrar;
  if (!libro) return;
  poner_error($('confirm-error'), '');
  $('confirm-si').disabled = true;
  const respuesta = await pedir('DELETE', '/libros/' + libro.id, { con_token: true });
  $('confirm-si').disabled = false;

  if (respuesta.ok) {
    cerrar_dialogos();
    if (estado.editando_id === libro.id) cerrar_formulario();
    avisar('«' + libro.nombre + '» se dio de baja.');
    if (estado.vista === 'detalle') location.hash = '#/';
    else if (estado.vista === 'panel') cargar_panel();
    return;
  }
  if (respuesta.status === 401) { sesion_vencida(respuesta.datos); return; }
  if (respuesta.status === 409) {
    mostrar($('dlg-confirmar'), false);
    $('conflicto-nombre').textContent = libro.nombre;
    $('conflicto-detalle').textContent = texto_de_error(respuesta.datos);
    mostrar($('dlg-409'), true);
    $('conflicto-ok').focus();
    return;
  }
  poner_error($('confirm-error'), texto_de_error(respuesta.datos));
}

// ---------- Rutas (#/, #/libros/{id}, #/login, #/panel) ----------

function mostrar_vista() {
  const ruta = location.hash || '#/';
  let vista = 'catalogo';
  let libro_id = null;
  const coincidencia = ruta.match(/^#\/libros\/(.+)$/);
  if (coincidencia) { vista = 'detalle'; libro_id = decodeURIComponent(coincidencia[1]); }
  else if (ruta === '#/login') vista = 'login';
  else if (ruta === '#/panel') vista = hay_sesion() ? 'panel' : 'login';

  if (ruta === '#/panel' && vista === 'login') { location.replace('#/login'); return; }

  const vista_anterior = estado.vista;
  estado.vista = vista;
  ['catalogo', 'detalle', 'login', 'panel'].forEach((nombre) => mostrar($('vista-' + nombre), nombre === vista));
  actualizar_navegacion();
  cerrar_dialogos();
  window.scrollTo(0, 0);

  if (vista === 'catalogo') cargar_catalogo();
  if (vista === 'detalle') cargar_detalle(libro_id);
  if (vista === 'login') {
    if (vista_anterior !== 'login') limpiar_login();
    $('l-correo').value = $('l-correo').value || sessionStorage.getItem(CLAVE_CORREO) || '';
  }
  if (vista === 'panel') {
    $('panel-correo').textContent = sessionStorage.getItem(CLAVE_CORREO) || '';
    if (vista_anterior !== 'panel' && estado.editando_id === null) mostrar($('form-libro'), false);
    cargar_panel();
    if (estado.pendiente_editar) {
      abrir_formulario(estado.pendiente_editar);
      estado.pendiente_editar = null;
    }
  } else {
    estado.pendiente_editar = null;
  }
  if (vista !== 'login') mostrar($('login-vencida'), false);
}

// ---------- Arranque ----------

function conectar_eventos() {
  document.querySelectorAll('[data-ir]').forEach((boton) => {
    boton.addEventListener('click', () => {
      const destino = boton.getAttribute('data-ir');
      if (location.hash === destino) mostrar_vista();
      else location.hash = destino;
    });
  });

  $('nav-salir').addEventListener('click', () => {
    cerrar_sesion_local();
    cerrar_formulario();
    avisar('Cerraste sesión.');
    if (location.hash === '#/' || location.hash === '') mostrar_vista();
    else location.hash = '#/';
  });

  $('f-autor').addEventListener('change', (e) => {
    estado.autor_filtro = e.target.value;
    estado.pagina = 0;
    cargar_catalogo();
  });
  $('quitar-filtro').addEventListener('click', () => {
    estado.autor_filtro = '';
    $('f-autor').value = '';
    estado.pagina = 0;
    cargar_catalogo();
  });
  $('primera-pagina').addEventListener('click', () => { estado.pagina = 0; cargar_catalogo(); });
  $('cat-anterior').addEventListener('click', () => { if (estado.pagina > 0) { estado.pagina -= 1; cargar_catalogo(); } });
  $('cat-siguiente').addEventListener('click', () => { estado.pagina += 1; cargar_catalogo(); });

  $('form-login').addEventListener('submit', iniciar_sesion);
  $('l-correo').addEventListener('input', () => poner_error_campo($('l-correo'), $('e-correo'), ''));
  $('l-pass').addEventListener('input', () => poner_error_campo($('l-pass'), $('e-pass'), ''));

  $('panel-nuevo').addEventListener('click', () => abrir_formulario(null));
  $('form-cerrar').addEventListener('click', cerrar_formulario);
  $('form-cancelar').addEventListener('click', cerrar_formulario);
  $('form-libro').addEventListener('submit', guardar_libro);
  $('f-nombre').addEventListener('input', () => {
    $('f-cuenta').textContent = $('f-nombre').value.length;
    poner_error_campo($('f-nombre'), $('e-nombre'), '');
  });
  $('f-aut').addEventListener('change', () => poner_error_campo($('f-aut'), $('e-aut'), ''));
  $('f-edi').addEventListener('change', () => poner_error_campo($('f-edi'), $('e-edi'), ''));
  $('panel-anterior').addEventListener('click', () => { if (estado.pagina_panel > 0) { estado.pagina_panel -= 1; cargar_panel(); } });
  $('panel-siguiente').addEventListener('click', () => { estado.pagina_panel += 1; cargar_panel(); });

  $('confirm-cancelar').addEventListener('click', cerrar_dialogos);
  $('confirm-si').addEventListener('click', confirmar_baja);
  $('conflicto-ok').addEventListener('click', cerrar_dialogos);
  ['dlg-confirmar', 'dlg-409'].forEach((id) => {
    $(id).addEventListener('keydown', (e) => { if (e.key === 'Escape') cerrar_dialogos(); });
  });

  window.addEventListener('hashchange', mostrar_vista);
}

async function arrancar() {
  conectar_eventos();
  await cargar_listas(); // los nombres de autor y editorial se cruzan con estas listas
  mostrar_vista();
}

arrancar();
