import { createCanvas } from "@napi-rs/canvas"
import { PDFDocument, StandardFonts } from "pdf-lib"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { bankRegionFromItems, paymentFromItems, pixelRegionFromLines } from "../lib/bank-region.mjs"
import { clipInvoiceFiles } from "../lib/payment-snippet.js"

const gate = vi.hoisted(() => ({
  recognize: vi.fn(async () => ({ data: { text: "", blocks: [] } })),
  terminate: vi.fn(async () => {}),
}))

vi.mock("tesseract.js", () => ({
  createWorker: vi.fn(async () => ({
    recognize: gate.recognize,
    terminate: gate.terminate,
  })),
}))

const invoiceIban = "DE41500105170123456789"

beforeEach(() => {
  gate.recognize.mockReset()
  gate.recognize.mockResolvedValue({ data: { text: "", blocks: [] } })
  gate.terminate.mockReset()
  gate.terminate.mockResolvedValue(undefined)
})

describe("bank region", () => {
  it("frames the iban line and the holder line above it", () => {
    const region = bankRegionFromItems([
      { str: "Kontoinhaber: Lieferant GmbH", transform: [1, 0, 0, 1, 40, 80], width: 160, height: 12 },
      { str: "IBAN DE41 5001 0517 0123 4567 89", transform: [1, 0, 0, 1, 40, 60], width: 180, height: 12 },
      { str: "Seite 1", transform: [1, 0, 0, 1, 40, 280], width: 40, height: 12 },
    ], invoiceIban)
    expect(region.x0).toBeLessThan(40)
    expect(region.y0).toBeLessThan(60)
    expect(region.y1).toBeGreaterThan(80)
    expect(region.y1).toBeLessThan(200)
    expect(pixelRegionFromLines([], invoiceIban, 100, 100)).toBeNull()
    expect(bankRegionFromItems([], invoiceIban)).toBeNull()
  })

  it("prefers the footer, then the right edge", () => {
    const page = { width: 595, height: 842 }
    const other = "DE02120300000000202051"
    const footer = paymentFromItems([
      { str: `IBAN ${other}`, transform: [1, 0, 0, 1, 40, 700], width: 220, height: 12 },
      { str: "Kontoinhaber: Unten GmbH", transform: [1, 0, 0, 1, 40, 80], width: 170, height: 12 },
      { str: `IBAN ${invoiceIban}`, transform: [1, 0, 0, 1, 40, 60], width: 220, height: 12 },
    ], page)
    expect(footer.iban).toBe(invoiceIban)
    expect(footer.holder).toBe("Unten GmbH")
    const letterhead = [
      { str: "Beispiel gUG (haftungsbeschränkt) - Hauptstraße 1", transform: [1, 0, 0, 1, 40, 780], width: 280, height: 12 },
      { str: `IBAN ${invoiceIban}`, transform: [1, 0, 0, 1, 40, 60], width: 220, height: 12 },
    ]
    expect(paymentFromItems(letterhead, page).holder).toBe("")
    const named = paymentFromItems(letterhead, page, "pdf", { seekProvider: true })
    expect(named.holder).toBe("Beispiel gUG")
    const right = paymentFromItems([
      { str: `IBAN ${other}`, transform: [1, 0, 0, 1, 40, 400], width: 220, height: 12 },
      { str: "Kontoinhaber: Rand GmbH", transform: [1, 0, 0, 1, 420, 420], width: 150, height: 12 },
      { str: `IBAN ${invoiceIban}`, transform: [1, 0, 0, 1, 420, 400], width: 160, height: 12 },
    ], page)
    expect(right.iban).toBe(invoiceIban)
    expect(right.holder).toBe("Rand GmbH")
    const sentence = paymentFromItems([
      { str: "Endbetrag", transform: [1, 0, 0, 1, 60, 360], width: 80, height: 12 },
      { str: `Wir bitten um Überweisung auf das Konto der Beispiel AG bei der Sparkasse, IBAN ${invoiceIban}; BIC: ABCDDEFFXXX`, transform: [1, 0, 0, 1, 60, 250], width: 480, height: 12 },
      { str: "Unsere USt-IdNr.: DE 242108068", transform: [1, 0, 0, 1, 60, 80], width: 200, height: 12 },
    ], page, "pdf", { seekProvider: true })
    expect(sentence.iban).toBe(invoiceIban)
    expect(sentence.holder).toBe("Beispiel AG")
    const split = paymentFromItems([
      { str: "IBAN DE41 5001", transform: [1, 0, 0, 1, 60, 400], width: 120, height: 12 },
      { str: "0517 0123 4567 89", transform: [1, 0, 0, 1, 60, 250], width: 140, height: 12 },
    ], page)
    expect(split.iban).toBe(invoiceIban)
    const region = bankRegionFromItems([
      { str: "Mitte der Seite", transform: [1, 0, 0, 1, 40, 70], width: 120, height: 12 },
      { str: `IBAN ${invoiceIban}`, transform: [1, 0, 0, 1, 420, 400], width: 160, height: 12 },
    ], invoiceIban, page)
    expect(region.x0).toBeGreaterThan(300)
    const columns = bankRegionFromItems([
      { str: "ZAHLUNGSINFORMATIONEN", transform: [1, 0, 0, 1, 60, 117], width: 147, height: 12 },
      { str: "Kontoinhaber", transform: [1, 0, 0, 1, 60, 78], width: 133, height: 12 },
      { str: `IBAN ${invoiceIban}`, transform: [1, 0, 0, 1, 60, 63], width: 187, height: 12 },
      { str: "BIC", transform: [1, 0, 0, 1, 60, 48], width: 97, height: 12 },
      { str: "PERSÖNLICHE DATEN", transform: [1, 0, 0, 1, 337, 117], width: 112, height: 12 },
      { str: "rechts", transform: [1, 0, 0, 1, 337, 63], width: 137, height: 12 },
    ], invoiceIban)
    expect(columns.x0).toBeGreaterThan(50)
    expect(columns.x1).toBeLessThan(260)
    expect(columns.y1).toBeGreaterThan(78)
    expect(columns.y1).toBeLessThan(110)
    expect(columns.y0).toBeLessThan(48)
    const wide = bankRegionFromItems([
      { str: `Amtsgericht Charlottenburg IBAN ${invoiceIban} 1/1`, transform: [1, 0, 0, 1, 30, 40], width: 420, height: 12 },
      { str: "Bank Beispielbank", transform: [1, 0, 0, 1, 200, 56], width: 110, height: 12 },
      { str: "Stornierung weit oben", transform: [1, 0, 0, 1, 30, 160], width: 300, height: 12 },
    ], invoiceIban)
    expect(wide.x0).toBeGreaterThan(180)
    expect(wide.x1).toBeLessThan(430)
    expect(wide.y1).toBeLessThan(80)
    expect(wide.y0).toBeGreaterThan(30)
  })
})

describe("clipInvoiceFiles", () => {
  it("stores a png of the bank block from a digital invoice", async () => {
    const pdf = await PDFDocument.create()
    const page = pdf.addPage()
    const font = await pdf.embedFont(StandardFonts.Helvetica)
    page.drawText("Kontoinhaber: Lieferant GmbH", { x: 50, y: 120, size: 12, font })
    page.drawText(`IBAN ${invoiceIban}`, { x: 50, y: 100, size: 12, font })
    const found = await clipInvoiceFiles([{
      name: "rechnung.pdf",
      type: "application/pdf",
      content: Buffer.from(await pdf.save()),
    }])
    expect(found.iban).toBe(invoiceIban)
    expect(found.holder).toBe("Lieferant GmbH")
    expect(found.png[0]).toBe(0x89)
    expect(found.png[1]).toBe(0x50)
  })

  it("crops the recognized lines of a photo", async () => {
    const canvas = createCanvas(220, 90)
    const png = canvas.toBuffer("image/png")
    gate.recognize.mockResolvedValue({
      data: {
        text: `Kontoinhaber Foto GmbH\nIBAN ${invoiceIban}`,
        blocks: [{
          paragraphs: [{
              lines: [
              { text: "Bank Foto", bbox: { x0: 4, y0: 2, x1: 70, y1: 12 } },
              { text: `IBAN ${invoiceIban}`, bbox: { x0: 4, y0: 16, x1: 110, y1: 28 } },
            ],
          }],
        }],
      },
    })
    const found = await clipInvoiceFiles([{ name: "beleg.png", type: "image/png", content: png }])
    expect(found.iban).toBe(invoiceIban)
    expect(found.png[0]).toBe(0x89)
    expect(gate.terminate).toHaveBeenCalled()
  })

  it("reads the iban from the bottom-right of a photo when the whole page has none", async () => {
    const canvas = createCanvas(400, 300)
    const png = canvas.toBuffer("image/png")
    gate.recognize
      .mockResolvedValueOnce({ data: { text: "Rechnung ohne Konto", blocks: [] } })
      .mockResolvedValueOnce({
        data: {
          text: `IBAN ${invoiceIban}`,
          blocks: [{
            paragraphs: [{
              lines: [{ text: `IBAN ${invoiceIban}`, bbox: { x0: 8, y0: 8, x1: 140, y1: 24 } }],
            }],
          }],
        },
      })
    const found = await clipInvoiceFiles([{ name: "beleg.jpg", type: "image/jpeg", content: png }])
    expect(found.iban).toBe(invoiceIban)
    expect(found.png[0]).toBe(0x89)
    expect(gate.recognize.mock.calls.length).toBeGreaterThanOrEqual(2)
  })

  it("reads the provider name only when that search is requested", async () => {
    const canvas = createCanvas(400, 300)
    const png = canvas.toBuffer("image/png")
    const ibanRead = {
      data: {
        text: `IBAN ${invoiceIban}`,
        blocks: [{
          paragraphs: [{
            lines: [{ text: `IBAN ${invoiceIban}`, bbox: { x0: 8, y0: 8, x1: 140, y1: 24 } }],
          }],
        }],
      },
    }
    gate.recognize.mockResolvedValue(ibanRead)
    const quiet = await clipInvoiceFiles([{ name: "beleg.jpg", type: "image/jpeg", content: png }])
    expect(quiet.iban).toBe(invoiceIban)
    expect(quiet.holder).toBe("")
    const calls = gate.recognize.mock.calls.length
    gate.recognize.mockResolvedValueOnce(ibanRead).mockResolvedValue({
      data: { text: "Beispiel gUG (haftungsbeschränkt)", blocks: [] },
    })
    const asked = await clipInvoiceFiles(
      [{ name: "beleg.jpg", type: "image/jpeg", content: png }],
      undefined,
      { seekProvider: true },
    )
    expect(asked.holder).toBe("Beispiel gUG")
    expect(gate.recognize.mock.calls.length).toBeGreaterThan(calls)
  })
})
