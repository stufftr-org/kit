---
"@stufftr/plugin-payment": minor
"@stufftr/cdn": minor
---

An invoice over another amount than the one chosen, without an amount, for a test network or that has run out is refused before it is shown or paid (`checkInvoice`, error code `bad-invoice`), and the amount stands above its QR code. `payWithWebln(invoice, amountMsat)` takes the amount now, and checks it too.
