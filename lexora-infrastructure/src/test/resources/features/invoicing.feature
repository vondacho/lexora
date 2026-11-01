Feature: Invoicing
  The office records its sessions in a folder and bills them with an invoice. An invoice bills every open session,
  deducts the advances received and adds the VAT.

  Background:
    Given a folder "Dupont c. Dupont" with the client Anne Dupont

  Scenario: A session is billed by the minute, plus its expenses
    When the office records a session of 90 minutes at CHF 200.00 an hour with CHF 12.50 of expenses
    Then the session amounts to CHF 312.50
    And the folder has CHF 312.50 to invoice

  Scenario: An invoice bills every open session and deducts the available advances
    Given a session of 60 minutes at CHF 200.00 an hour
    And a session of 30 minutes at CHF 200.00 an hour
    And Anne Dupont paid an advance of CHF 100.00
    When the office issues an invoice with 0 % VAT
    Then the invoice bills CHF 300.00 of sessions and deducts CHF 100.00 of advances
    And the invoice amounts to CHF 200.00
    And the folder has CHF 0.00 to invoice

  Scenario Outline: The VAT is truncated to 10 centimes
    Given a session of <minutes> minutes at CHF 200.00 an hour with CHF <expenses> of expenses
    When the office issues an invoice with <rate> % VAT
    Then the invoice has CHF <vat> of VAT
    And the invoice amounts to CHF <total>

    Examples:
      | minutes | expenses | rate | vat   | total  |
      | 90      | 12.50    | 7.7  | 24.00 | 336.50 |
      | 60      | 0.00     | 8.1  | 16.20 | 216.20 |
      | 45      | 3.35     | 8.1  | 12.40 | 165.75 |

  Scenario: A discount is rounded to 5 centimes and deducted before the VAT
    Given a session of 60 minutes at CHF 200.00 an hour
    When the office issues an invoice with 8.1 % VAT and a discount of CHF 12.33
    Then the invoice has a discount of CHF 12.35
    And the invoice has CHF 15.10 of VAT
    And the invoice amounts to CHF 202.75

  Scenario: An invoiced session can no longer be changed
    Given a session of 60 minutes at CHF 200.00 an hour
    And the office issued an invoice
    When the office changes the session to 90 minutes
    Then it is refused because the session is invoiced
    When the office deletes the session
    Then it is refused because the session is invoiced

  Scenario: Deleting an invoice makes its sessions billable again
    Given a session of 60 minutes at CHF 200.00 an hour
    And the office issued an invoice
    When the office deletes the invoice
    Then the folder has CHF 200.00 to invoice

  Scenario: An invoice shared by two clients, reminded, paid and cancelled
    Given the folder has a second client Paul Dupont
    And a session of 90 minutes at CHF 200.00 an hour with CHF 12.50 of expenses
    And Anne Dupont paid an advance of CHF 100.00
    When the office issues an invoice with 7.7 % VAT, shared CHF 118.27 by Anne Dupont and CHF 118.23 by Paul Dupont
    Then the invoice amounts to CHF 236.50
    And Anne Dupont's share is CHF 118.25
    And the invoice is due on 2026-06-01
    And the invoice is among the open debts
    When Anne Dupont pays CHF 236.00 on the invoice
    Then the invoice is paid
    When the office cancels that payment
    Then the invoice is not paid
    When the office sends a reminder on 2026-06-10
    Then the reminder is number 1 and claims CHF 236.50

  Scenario: There is nothing to invoice in a folder without open session nor advance
    When the office issues an invoice with 0 % VAT
    Then it is refused because there is nothing to invoice
