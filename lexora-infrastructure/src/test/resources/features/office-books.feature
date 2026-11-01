Feature: Office books
  The office records what it pays: one-off expenses, and standing orders executed month by month into paid
  payments that the expense report counts.

  Scenario: A standing order is executed into a paid payment, its day kept within the month
    Given a standing order of CHF 2154.00 to "Régie" on day 31 of each month
    When the office executes the standing orders of 2025-02
    Then the order to "Régie" is paid on 2025-02-28
    And the next month to execute is 2025-03
    And the expenses from 2025-02-01 to 2025-02-28 amount to CHF 2154.00

  Scenario: A one-off expense can be changed, a standing order's payment only deleted
    Given an expense of CHF 54.10 to "Papeterie" on 2024-03-04
    When the office changes it to CHF 61.30 with 8.1 % VAT, paid on 2024-03-10
    Then the expense amounts to CHF 61.30, paid on 2024-03-10
    And a standing-order payment cannot be entered by hand
    Given a standing order of CHF 80.00 to "Telco" on day 5 of each month
    When the office executes the standing orders of 2024-03
    Then the payment to "Telco" cannot be changed
    But it can be deleted
