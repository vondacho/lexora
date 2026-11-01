Feature: Payment slips and paid requests
  A payment slip shows what was received with it; a paid request is listed among the paid documents, under
  « Provisions ».

  Scenario: A request paid with a slip
    Given Dana is logged in
    And a folder "E2E Rochat" for Léa Rochat with a request of 500 paid with the slip "210000000003139471430009017"
    When Dana opens the payment slips of the folder
    Then the slip reads "21 00000 00003 13947 14300 09017"
    And the slip shows 500.00 received for the request
    When Dana opens what was received with the slip
    Then the selected item is an advance
    When Dana looks at the paid documents
    Then the request is listed for the folder
    When Dana shows only "Factures"
    Then the folder is not listed
    When Dana shows only "Provisions"
    Then the folder's row reads "1 avance"
    When Dana opens the request from the paid documents
    Then the request is shown in its folder
