Feature: Receipts
  What a client pays may cover several documents at once: each invoice line becomes a payment of the invoice, each
  request line an advance on the request. The client's statement then shows what is still owed.

  Scenario: One receipt pays an invoice and part of a request
    Given a folder "Keller" with the client Paul Keller
    And a session of 60 minutes at CHF 200.00 an hour
    And the office issued an invoice
    And the office requested a provision of CHF 400.00 from Paul Keller
    When Paul Keller pays CHF 200.00 on the invoice and CHF 150.00 on the request
    Then the invoice is paid
    And Paul Keller still owes CHF 250.00 on the request
