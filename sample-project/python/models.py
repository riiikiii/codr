from dataclasses import dataclass


@dataclass
class Invoice:
    invoice_id: str
    amount_cents: int
    paid: bool = False

    def mark_paid(self) -> None:
        self.paid = True
