from .models import Invoice


class BillingProcessor:
    def __init__(self) -> None:
        self._ledger: dict[str, Invoice] = {}

    def settle(self, invoice: Invoice) -> Invoice:
        invoice.mark_paid()
        self._ledger[invoice.invoice_id] = invoice
        return invoice


def format_invoice(invoice: Invoice) -> str:
    status = "PAID" if invoice.paid else "OPEN"
    return f"{invoice.invoice_id}: ${invoice.amount_cents / 100:.2f} [{status}]"
