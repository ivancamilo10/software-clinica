import "server-only";
import { LOGO_PDF } from "./logo-pdf";
import { bytesDeBase64 } from "./bytes";
import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFImage, type PDFPage } from "pdf-lib";

const A4 = { w: 595.28, h: 841.89 };
const M = 50;
const TINTA = rgb(0.17, 0.13, 0.19);
const GRIS = rgb(0.42, 0.38, 0.44);
const AZUL = rgb(0.059, 0.384, 0.996);
const LINEA = rgb(0.87, 0.85, 0.88);

/** Las fuentes estándar del PDF sólo tienen Latin-1: se cambian los signos que no existen allí para no romper el documento. */
const limpiar = (s: string) =>
  s
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/\u2026/g, "...")
    .replace(/\u2082/g, "2")
    .replace(/[\u2212\u2011]/g, "-")
    .replace(/[\u00a0\u2007\u2009\u202f]/g, " ")
    .replace(/\t/g, "    ")
    .replace(/\r/g, "")
    .replace(/[^\n\x20-\x7e\u00a1-\u00ff\u2013\u2014\u2022\u20ac]/g, "");

/** Documento PDF con encabezado de la consulta, texto que fluye entre páginas y pie con número de página. */
export class Documento {
  private y = 0;
  private pagina!: PDFPage;
  private constructor(
    private readonly pdf: PDFDocument,
    private readonly normal: PDFFont,
    private readonly fuerte: PDFFont,
    private readonly encabezado: string[],
    private readonly logo: PDFImage | null,
    private readonly identidad: string[],
  ) {}

  static async crear(o: { titulo: string; subtitulo?: string; encabezado: (string | null | undefined | false)[]; logo?: boolean; /** Nombre y número que se repiten arriba en cada hoja. */ identidad?: string[] }) {
    const pdf = await PDFDocument.create();
    pdf.setTitle(limpiar(o.titulo));
    pdf.setLanguage("es-CO");
    pdf.setCreator("Software de la consulta");
    const d = new Documento(pdf, await pdf.embedFont(StandardFonts.Helvetica), await pdf.embedFont(StandardFonts.HelveticaBold), o.encabezado.filter((x): x is string => !!x).map(limpiar), o.logo ? await pdf.embedPng(bytesDeBase64(LOGO_PDF)) : null, (o.identidad ?? []).map(limpiar));
    d.nuevaPagina();
    d.y -= 8;
    d.escribir(o.titulo, { tam: 17, fuerte: true });
    if (o.subtitulo) d.escribir(o.subtitulo, { tam: 9, color: GRIS });
    d.y -= 6;
    return d;
  }

  private nuevaPagina() {
    this.pagina = this.pdf.addPage([A4.w, A4.h]);
    this.y = A4.h - M;
    const [nombre, ...resto] = this.encabezado;
    if (this.logo || this.identidad.length) return this.membrete(nombre, resto);
    if (nombre) this.pagina.drawText(nombre, { x: M, y: this.y, size: 11, font: this.fuerte, color: AZUL });
    if (resto.length) this.pagina.drawText(this.partir(resto.join("  |  "), this.normal, 8, A4.w - 2 * M)[0] ?? "", { x: M, y: this.y - 12, size: 8, font: this.normal, color: GRIS });
    this.y -= 22;
    this.pagina.drawLine({ start: { x: M, y: this.y }, end: { x: A4.w - M, y: this.y }, thickness: 1, color: AZUL });
    this.y -= 18;
  }

  /** Encabezado con logo a la izquierda y la persona a la derecha, igual en todas las hojas. */
  private membrete(nombre: string | undefined, resto: string[]) {
    const alto = 44;
    const arriba = A4.h - 34;
    let x = M;
    if (this.logo) {
      const ancho = (this.logo.width / this.logo.height) * alto;
      this.pagina.drawImage(this.logo, { x, y: arriba - alto, width: ancho, height: alto });
      x += ancho + 12;
    }
    const anchoDer = 165;
    const util = A4.w - M - x - (this.identidad.length ? anchoDer + 12 : 0);
    if (nombre) this.pagina.drawText(this.partir(nombre, this.fuerte, 11, util)[0], { x, y: arriba - 12, size: 11, font: this.fuerte, color: TINTA });
    this.partir(resto.join("  |  "), this.normal, 7.5, util).slice(0, 3).forEach((l, i) => this.pagina.drawText(l, { x, y: arriba - 23 - i * 9.5, size: 7.5, font: this.normal, color: GRIS }));
    this.identidad.flatMap((t, i) => this.partir(t, i ? this.normal : this.fuerte, i ? 8 : 9, anchoDer).map((l) => ({ l, i }))).slice(0, 4).forEach(({ l, i }, n) => {
      const f = i ? this.normal : this.fuerte;
      const tam = i ? 8 : 9;
      this.pagina.drawText(l, { x: A4.w - M - f.widthOfTextAtSize(l, tam), y: arriba - 12 - n * 10.5, size: tam, font: f, color: i ? GRIS : TINTA });
    });
    this.y = arriba - alto - 8;
    this.pagina.drawLine({ start: { x: M, y: this.y }, end: { x: A4.w - M, y: this.y }, thickness: 1, color: AZUL });
    this.y -= 16;
  }

  /** Reserva alto para que lo que sigue no se separe entre hojas. */
  junto(alto: number) {
    this.espacio(alto);
    return this;
  }

  /** Firma de quien atendió: imagen (si la registró), renglón, nombre, registro y fecha. Nunca se parte entre hojas. */
  async firma(o: { imagen?: string | null; nombre: string; detalle: string; fecha: string }) {
    this.espacio(96);
    this.y -= 6;
    if (o.imagen) await this.imagen(o.imagen, 40);
    else this.y -= 14;
    this.y -= 4;
    this.pagina.drawLine({ start: { x: M, y: this.y }, end: { x: M + 230, y: this.y }, thickness: 0.8, color: TINTA });
    this.y -= 1;
    return this.escribir(o.nombre, { tam: 10, fuerte: true }).escribir(o.detalle, { tam: 8.5 }).escribir(o.fecha, { tam: 8, color: GRIS });
  }

  private espacio(alto: number) {
    if (this.y - alto < M + 24) this.nuevaPagina();
  }

  private partir(texto: string, f: PDFFont, tam: number, ancho: number) {
    const lineas: string[] = [];
    for (const parrafo of texto.split("\n")) {
      let actual = "";
      for (let palabra of parrafo.split(" ")) {
        // Una palabra más ancha que la línea (una huella, un CUFE) se corta por letras.
        while (f.widthOfTextAtSize(palabra, tam) > ancho) {
          let n = palabra.length;
          while (n > 1 && f.widthOfTextAtSize(palabra.slice(0, n), tam) > ancho) n--;
          if (actual) lineas.push(actual);
          actual = "";
          lineas.push(palabra.slice(0, n));
          palabra = palabra.slice(n);
        }
        const prueba = actual ? `${actual} ${palabra}` : palabra;
        if (f.widthOfTextAtSize(prueba, tam) > ancho) {
          lineas.push(actual);
          actual = palabra;
        } else actual = prueba;
      }
      lineas.push(actual);
    }
    return lineas;
  }

  escribir(texto: string, o: { tam?: number; fuerte?: boolean; color?: ReturnType<typeof rgb> } = {}) {
    const tam = o.tam ?? 10;
    const f = o.fuerte ? this.fuerte : this.normal;
    for (const l of this.partir(limpiar(texto), f, tam, A4.w - 2 * M)) {
      this.espacio(tam * 1.45);
      this.y -= tam * 1.45;
      if (l) this.pagina.drawText(l, { x: M, y: this.y, size: tam, font: f, color: o.color ?? TINTA });
    }
    return this;
  }

  seccion(titulo: string) {
    this.espacio(46);
    this.y -= 12;
    this.escribir(titulo, { tam: 12, fuerte: true, color: AZUL });
    this.y -= 2;
    return this;
  }

  dato(nombre: string, valor: string | null | undefined) {
    if (!valor) return this;
    this.espacio(32); // el título no queda solo al final de la página
    this.escribir(nombre, { tam: 8.5, fuerte: true, color: GRIS });
    this.escribir(valor, { tam: 10 });
    this.y -= 4;
    return this;
  }

  /** Datos cortos en tres columnas. Lo vacío se escribe «Sin dato»: en una historia no quedan espacios en blanco. */
  ficha(datos: [string, string | null][]) {
    const col = (A4.w - 2 * M) / 3;
    for (let i = 0; i < datos.length; i += 3) {
      const fila = datos.slice(i, i + 3).map(([k, v]) => ({ k: limpiar(k), v: this.partir(limpiar(v ?? "Sin dato"), this.normal, 9.5, col - 12) }));
      const alto = 14 + Math.max(...fila.map((f) => f.v.length)) * 12.5 + 5;
      this.espacio(alto);
      fila.forEach((f, n) => {
        const x = M + n * col;
        this.pagina.drawText(f.k, { x, y: this.y - 10, size: 8, font: this.fuerte, color: GRIS });
        f.v.forEach((l, j) => this.pagina.drawText(l, { x, y: this.y - 22 - j * 12.5, size: 9.5, font: this.normal, color: TINTA }));
      });
      this.y -= alto;
    }
    return this;
  }

  nota(texto: string) {
    this.espacio(24); // dos renglones juntos: una huella no se parte entre páginas
    return this.escribir(texto, { tam: 8, color: GRIS });
  }

  aviso(texto: string) {
    return this.escribir(texto, { tam: 10, fuerte: true, color: rgb(0.75, 0.16, 0.14) });
  }

  separador() {
    this.espacio(16);
    this.y -= 8;
    this.pagina.drawLine({ start: { x: M, y: this.y }, end: { x: A4.w - M, y: this.y }, thickness: 0.7, color: LINEA });
    this.y -= 4;
    return this;
  }

  /** Tabla con anchos relativos; las columnas de `derecha` se alinean a la derecha (cifras). */
  tabla(encabezado: string[], filas: (string | number | null)[][], anchos: number[], derecha: number[] = []) {
    const util = A4.w - 2 * M;
    const suma = anchos.reduce((a, b) => a + b, 0);
    const w = anchos.map((a) => (a / suma) * util);
    const pintar = (celdas: string[], f: PDFFont, color = TINTA) => {
      const partes = celdas.map((c, i) => this.partir(limpiar(c), f, 8.5, w[i] - 8));
      const alto = Math.max(...partes.map((p) => p.length)) * 11.5 + 6;
      this.espacio(alto);
      let x = M;
      partes.forEach((p, i) => {
        p.forEach((l, k) => {
          const dx = derecha.includes(i) ? w[i] - 8 - f.widthOfTextAtSize(l, 8.5) : 0;
          this.pagina.drawText(l, { x: x + dx, y: this.y - 10 - k * 11.5, size: 8.5, font: f, color });
        });
        x += w[i];
      });
      this.y -= alto;
      this.pagina.drawLine({ start: { x: M, y: this.y }, end: { x: A4.w - M, y: this.y }, thickness: 0.5, color: LINEA });
    };
    this.y -= 4;
    pintar(encabezado, this.fuerte, GRIS);
    for (const f of filas) pintar(f.map((c) => (c == null ? "" : String(c))), this.normal);
    return this;
  }

  /** Imagen PNG en data URL (firma, código QR). Una imagen dañada no impide generar el documento. */
  async imagen(dataUrl: string | null | undefined, alto = 60) {
    const m = /^data:image\/png;base64,(.+)$/.exec(dataUrl ?? "");
    if (!m) return this;
    let img: PDFImage;
    try {
      img = await this.pdf.embedPng(bytesDeBase64(m[1]));
    } catch {
      return this.nota("(imagen no legible)");
    }
    const escala = Math.min(alto / img.height, 220 / img.width);
    this.espacio(alto + 8);
    this.y -= img.height * escala + 6;
    this.pagina.drawImage(img, { x: M, y: this.y, width: img.width * escala, height: img.height * escala });
    return this;
  }

  /** Cierre de una factura: el QR a la izquierda y las cifras con el total a la derecha, siempre en la misma hoja. */
  async cierre(o: { qr: string | null; cifras: [string, string][]; total: string }) {
    const alto = Math.max(112, o.cifras.length * 17 + 40);
    this.espacio(alto + 14);
    const arriba = this.y - 12;
    const m = /^data:image\/png;base64,(.+)$/.exec(o.qr ?? "");
    if (m) this.pagina.drawImage(await this.pdf.embedPng(bytesDeBase64(m[1])), { x: M, y: arriba - 104, width: 104, height: 104 });
    const x = A4.w - M - 230;
    const der = A4.w - M - 4;
    let y = arriba - 11;
    for (const [k, v] of o.cifras.map((c) => c.map(limpiar))) {
      this.pagina.drawText(k, { x, y, size: 9.5, font: this.normal, color: GRIS });
      this.pagina.drawText(v, { x: der - this.normal.widthOfTextAtSize(v, 9.5), y, size: 9.5, font: this.normal, color: TINTA });
      y -= 17;
    }
    const total = limpiar(o.total);
    this.pagina.drawLine({ start: { x, y: y + 9 }, end: { x: A4.w - M, y: y + 9 }, thickness: 1, color: AZUL });
    this.pagina.drawText("Total", { x, y: y - 11, size: 13, font: this.fuerte, color: TINTA });
    this.pagina.drawText(total, { x: der - this.fuerte.widthOfTextAtSize(total, 15), y: y - 11, size: 15, font: this.fuerte, color: TINTA });
    this.y = arriba - alto;
    return this;
  }

  /** Dos fotos JPEG lado a lado (base64), con su rótulo. Si falta una, queda el recuadro con el aviso. */
  async pareja(fotos: { rotulo: string; jpeg: string | null; vacio?: string }[]) {
    const ancho = (A4.w - 2 * M - 16) / 2;
    const alto = 230;
    this.espacio(alto + 26);
    const arriba = this.y - 6;
    for (const [i, f] of fotos.entries()) {
      const x = M + i * (ancho + 16);
      const [rotulo] = this.partir(limpiar(f.rotulo), this.fuerte, 9, ancho);
      this.pagina.drawText(rotulo ?? "", { x, y: arriba - 9, size: 9, font: this.fuerte, color: TINTA });
      const caja = arriba - 16 - alto;
      let img: PDFImage | null = null;
      try {
        img = f.jpeg ? await this.pdf.embedJpg(bytesDeBase64(f.jpeg)) : null;
      } catch {
        /* foto dañada: se deja el recuadro */
      }
      if (img) {
        const e = Math.min(ancho / img.width, alto / img.height);
        this.pagina.drawImage(img, { x, y: caja + alto - img.height * e, width: img.width * e, height: img.height * e });
      } else {
        this.pagina.drawRectangle({ x, y: caja, width: ancho, height: alto, borderColor: LINEA, borderWidth: 1 });
        this.pagina.drawText(limpiar(f.jpeg ? "(foto no legible)" : (f.vacio ?? "Sin foto")), { x: x + 12, y: caja + alto / 2, size: 9, font: this.normal, color: GRIS });
      }
    }
    this.y = arriba - 16 - alto - 8;
    return this;
  }

  /** Vistas del rostro lado a lado con los puntos aplicados y su cantidad. */
  async rostros(vistas: { rotulo: string; jpeg: string; puntos: { u: number; v: number; color: string; texto: string }[] }[]) {
    const ancho = (A4.w - 2 * M - 12 * (vistas.length - 1)) / vistas.length;
    const alto = (ancho * 1.73) / 1.3;
    this.espacio(alto + 22);
    const arriba = this.y - 16;
    for (const [i, v] of vistas.entries()) {
      const x = M + i * (ancho + 12);
      this.pagina.drawText(limpiar(v.rotulo), { x, y: this.y - 10, size: 8.5, font: this.fuerte, color: GRIS });
      this.pagina.drawImage(await this.pdf.embedJpg(bytesDeBase64(v.jpeg)), { x, y: arriba - alto, width: ancho, height: alto });
      for (const p of v.puntos) {
        const [r, g, b] = [1, 3, 5].map((n) => parseInt(p.color.slice(n, n + 2), 16) / 255);
        const cx = x + p.u * ancho;
        const cy = arriba - p.v * alto;
        this.pagina.drawCircle({ x: cx, y: cy, size: 5.2, color: rgb(r, g, b), borderColor: rgb(1, 1, 1), borderWidth: 0.8 });
        this.pagina.drawText(p.texto, { x: cx - this.fuerte.widthOfTextAtSize(p.texto, 5.5) / 2, y: cy - 1.9, size: 5.5, font: this.fuerte, color: rgb(1, 1, 1) });
      }
    }
    this.y = arriba - alto - 6;
    return this;
  }

  /** Empieza en hoja nueva. */
  salto() {
    this.nuevaPagina();
    return this;
  }

  async terminar(pie: string) {
    const paginas = this.pdf.getPages();
    paginas.forEach((p, i) => {
      const [linea] = this.partir(limpiar(pie), this.normal, 7.5, A4.w - 2 * M - 60);
      p.drawText(linea ?? "", { x: M, y: 30, size: 7.5, font: this.normal, color: GRIS });
      const n = `${i + 1} de ${paginas.length}`;
      p.drawText(n, { x: A4.w - M - this.normal.widthOfTextAtSize(n, 7.5), y: 30, size: 7.5, font: this.normal, color: GRIS });
    });
    return this.pdf.save();
  }
}

/** Une un PDF ya emitido con su anexo, sin tocar el contenido del primero. */
export async function unirPdf(original: Uint8Array, anexo: Uint8Array) {
  const [a, b] = await Promise.all([PDFDocument.load(original), PDFDocument.load(anexo)]);
  for (const p of await a.copyPages(b, b.getPageIndices())) a.addPage(p);
  return a.save();
}
