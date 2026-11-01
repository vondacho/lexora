Feature: Corrections
  A document can be corrected, settled at a date and reopened; a session can no longer be changed once invoiced.

  Background:
    Given Dana is logged in

  Scenario: An invoice is corrected, settled and reopened
    When Dana opens "f1" in folder 2
    And Dana gives a discount of 20 on the invoice
    Then the selected document shows "Rabais"
    When Dana settles the document
    Then the selected document shows "Payée le"
    When Dana reopens the document
    Then the selected document shows "Reste dû"

  Scenario: An invoiced session cannot be edited
    When Dana opens "h3" in folder 2
    Then the selected item cannot be modified
