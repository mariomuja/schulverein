import { PDFDocument, StandardFonts } from "pdf-lib"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { paymentFromInvoiceText, providerFromText } from "../lib/invoice-payment.mjs"
import { jpegStreams, readInvoiceFiles } from "../lib/read-invoice.js"

const gate = vi.hoisted(() => ({
  recognize: vi.fn(async () => ({ data: { text: "" } })),
  terminate: vi.fn(async () => {}),
  createWorker: vi.fn(),
}))

vi.mock("tesseract.js", () => ({
  createWorker: (...args) => gate.createWorker(...args),
}))

const invoiceIban = "DE41500105170123456789"
const otherIban = "DE02120300000000202051"

beforeEach(() => {
  gate.recognize.mockReset()
  gate.recognize.mockResolvedValue({ data: { text: "" } })
  gate.terminate.mockReset()
  gate.terminate.mockResolvedValue(undefined)
  gate.createWorker.mockReset()
  gate.createWorker.mockImplementation(async () => ({
    recognize: gate.recognize,
    terminate: gate.terminate,
  }))
})

describe("paymentFromInvoiceText", () => {
  it("reads the labeled account and ignores an invalid number", () => {
    expect(paymentFromInvoiceText("")).toBeNull()
    expect(paymentFromInvoiceText("IBAN DE00")).toBeNull()
    expect(paymentFromInvoiceText(`USt-ID DE334908967\nIBAN ${invoiceIban}`).iban).toBe(invoiceIban)
    expect(paymentFromInvoiceText(`DE41 5001 0517 0123 4567 89`).iban).toBe(invoiceIban)
    const found = paymentFromInvoiceText(
      `Altes Konto ${otherIban}\nKontoinhaber: Lieferant GmbH\nIBAN: DE41 5001 0517 0123 4567 89`,
    )
    expect(found).toEqual({
      iban: invoiceIban,
      holder: "Lieferant GmbH",
      several: true,
    })
  })

  it("repairs a misread digit and keeps a name beside the longer label", () => {
    const misread = invoiceIban.replace("0", "O")
    const found = paymentFromInvoiceText(`Zahlungsempfänger: Lange Firma GmbH\n${misread}`)
    expect(found.iban).toBe(invoiceIban)
    expect(found.holder).toBe("Lange Firma GmbH")
    expect(found.several).toBe(false)
    expect(paymentFromInvoiceText("IBAN DEOOOOOOOOOOOOOOOOOOOO")).toBeNull()
    const glued = paymentFromInvoiceText(`IBAN.: ${invoiceIban} BIC: INGDDEFFXXX`)
    expect(glued.iban).toBe(invoiceIban)
  })

  it("leaves the holder empty when the line is only a label", () => {
    const found = paymentFromInvoiceText(`Kontoinhaber:\nIBAN ${invoiceIban}`)
    expect(found.holder).toBe("")
    expect(providerFromText("Beispiel gUG (haftungsbeschränkt) - Hauptstraße 1 - 20095 Hamburg")).toBe("Beispiel gUG")
    expect(providerFromText("Beispiel gUG (haftungsbeschränkt) + Hauptstraße 1")).toBe("Beispiel gUG")
    expect(providerFromText("Beispiel GmbH (mit beschränkter Haftung)")).toBe("Beispiel GmbH")
    expect(providerFromText("Beispiel UG (haftungsbeschr.)")).toBe("Beispiel UG")
    const named = paymentFromInvoiceText(`Beispiel gUG (haftungsbeschränkt) - Hauptstraße 1\nIBAN ${invoiceIban}`, { seekProvider: true })
    expect(named.holder).toBe("Beispiel gUG")
    expect(paymentFromInvoiceText(`Beispiel gUG (haftungsbeschränkt) - Hauptstraße 1\nIBAN ${invoiceIban}`).holder).toBe("")
    const labeled = paymentFromInvoiceText(`Kontoinhaber: Beispiel gUG (haftungsbeschränkt)\nIBAN ${invoiceIban}`)
    expect(labeled.holder).toBe("Beispiel gUG")
    expect(paymentFromInvoiceText(`Bank Beispielbank\nIBAN ${invoiceIban}`).holder).toBe("")
    const sentence = `Wir bitten um Überweisung auf das Konto der Beispiel AG bei der Sparkasse, IBAN ${invoiceIban}; BIC: ABCDDEFFXXX`
    expect(providerFromText(sentence)).toBe("Beispiel AG")
    expect(paymentFromInvoiceText(`${sentence}\nUnsere USt-IdNr.: DE 242108068`, { seekProvider: true }).iban).toBe(invoiceIban)
    expect(paymentFromInvoiceText(`${sentence}\nUnsere USt-IdNr.: DE 242108068`).holder).toBe("")
  })
})

describe("readInvoiceFiles", () => {
  it("reads a digital invoice without ocr", async () => {
    const pdf = await PDFDocument.create()
    const page = pdf.addPage()
    const font = await pdf.embedFont(StandardFonts.Helvetica)
    page.drawText("Kontoinhaber: Lieferant GmbH", { x: 50, y: 700, size: 12, font })
    page.drawText(`IBAN ${invoiceIban}`, { x: 50, y: 680, size: 12, font })
    const content = Buffer.from(await pdf.save())
    const found = await readInvoiceFiles([{ name: "rechnung.pdf", type: "application/pdf", content }])
    expect(found.iban).toBe(invoiceIban)
    expect(found.holder).toBe("Lieferant GmbH")
    expect(gate.createWorker).not.toHaveBeenCalled()
  })

  it("runs ocr for a photo and for a scanned page", async () => {
    gate.recognize.mockResolvedValue({
      data: { text: `Kontoinhaber Foto GmbH\nIBAN ${invoiceIban}` },
    })
    const photo = await readInvoiceFiles([{ name: "beleg.jpg", type: "application/octet-stream", content: Buffer.from("bild") }])
    expect(photo.holder).toContain("Foto GmbH")
    expect(photo.iban).toBe(invoiceIban)
    expect(gate.terminate).toHaveBeenCalled()

    const jpeg = Buffer.concat([
      Buffer.from([0xff, 0xd8, 0xff]),
      Buffer.alloc(8000, 7),
      Buffer.from([0xff, 0xd9]),
    ])
    gate.recognize
      .mockResolvedValueOnce({ data: { text: "keine angabe" } })
      .mockResolvedValueOnce({ data: { text: `Kontoinhaber: Scan GmbH\nIBAN ${invoiceIban}` } })
    const scan = await readInvoiceFiles([{
      name: "scan.pdf",
      type: "",
      content: Buffer.concat([Buffer.from("%PDF-1.1 broken"), jpeg, jpeg]),
    }])
    expect(scan.iban).toBe(invoiceIban)
    expect(jpegStreams(Buffer.from([0xff, 0xd8, 0xff, 0xff, 0xd9]))).toEqual([])
    expect(await readInvoiceFiles([])).toBeNull()
    expect(await readInvoiceFiles([{ name: "notiz.txt", type: "text/plain", content: Buffer.from(invoiceIban) }])).toBeNull()
  })

  it("reports a failed reading", async () => {
    gate.createWorker.mockRejectedValueOnce(new Error("down"))
    await expect(readInvoiceFiles([{ name: "bild.png", type: "image/png", content: Buffer.from("x") }])).rejects.toThrow("ocr")
  })
})
