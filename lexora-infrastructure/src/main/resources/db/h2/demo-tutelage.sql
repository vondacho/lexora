-- A tutelage folder with its own books: the rent and the health insurance of the person under guardianship as
-- standing orders, with their payments of this month and the last, and two one-off payments (one not yet paid).
INSERT INTO invo_folders (fold_date, fold_name, fold_status, fold_first_date, fold_handled_by, fold_type, fold_comment, fold_mute_user, fold_mute_date)
  VALUES (DATEADD(DAY, -400, CURRENT_DATE), 'Dubois (tutelle)', 'En cours', DATEADD(DAY, -390, CURRENT_DATE), 'dmo', 2, 'Curatelle de portée générale', 'demo', CURRENT_DATE);
UPDATE invo_folders SET fold_number = fold_id WHERE fold_number IS NULL;
INSERT INTO invo_customers (cust_folder_id, cust_title, cust_first_name, cust_last_name, cust_address, cust_zip, cust_city, cust_mob_phone, cust_email, cust_is_billing, cust_mute_user, cust_mute_date)
  VALUES ((SELECT fold_id FROM invo_folders WHERE fold_name = 'Dubois (tutelle)'), 'Madame', 'Rose', 'Dubois', 'Rue des Parcs 40', '2000', 'Neuchâtel', NULL, NULL, FALSE, 'demo', CURRENT_DATE);
INSERT INTO book_orders (ord_folder_id, ord_creditor, ord_title, ord_amount, ord_tax_rate, ord_tax, ord_day, ord_enabled, ord_mute_user, ord_mute_date) VALUES
  ((SELECT fold_id FROM invo_folders WHERE fold_name = 'Dubois (tutelle)'), 'Régie des Parcs', 'Loyer de Mme Dubois', 1180, 0, 0, 1, TRUE, 'demo', CURRENT_DATE),
  ((SELECT fold_id FROM invo_folders WHERE fold_name = 'Dubois (tutelle)'), 'Caisse maladie Helvetia', 'Prime d’assurance maladie', 412.35, 0, 0, 10, TRUE, 'demo', CURRENT_DATE);
INSERT INTO book_payments (pay_folder_id, pay_kind, pay_date, pay_no, pay_creditor, pay_title, pay_amount, pay_tax_rate, pay_tax, pay_payed_date, pay_mute_user, pay_mute_date)
  VALUES ((SELECT fold_id FROM invo_folders WHERE fold_name = 'Dubois (tutelle)'), 3, DATEADD(DAY, 1 - DAY(CURRENT_DATE), CURRENT_DATE), NULL, 'Régie des Parcs', 'Loyer de Mme Dubois', 1180.00, 0, 0.00, DATEADD(DAY, 1 - DAY(CURRENT_DATE), CURRENT_DATE), 'demo', CURRENT_DATE);
INSERT INTO book_payments (pay_folder_id, pay_kind, pay_date, pay_no, pay_creditor, pay_title, pay_amount, pay_tax_rate, pay_tax, pay_payed_date, pay_mute_user, pay_mute_date)
  VALUES ((SELECT fold_id FROM invo_folders WHERE fold_name = 'Dubois (tutelle)'), 3, DATEADD(MONTH, -1, DATEADD(DAY, 1 - DAY(CURRENT_DATE), CURRENT_DATE)), NULL, 'Régie des Parcs', 'Loyer de Mme Dubois', 1180.00, 0, 0.00, DATEADD(MONTH, -1, DATEADD(DAY, 1 - DAY(CURRENT_DATE), CURRENT_DATE)), 'demo', CURRENT_DATE);
INSERT INTO book_payments (pay_folder_id, pay_kind, pay_date, pay_no, pay_creditor, pay_title, pay_amount, pay_tax_rate, pay_tax, pay_payed_date, pay_mute_user, pay_mute_date)
  VALUES ((SELECT fold_id FROM invo_folders WHERE fold_name = 'Dubois (tutelle)'), 3, DATEADD(DAY, 9, DATEADD(MONTH, -1, DATEADD(DAY, 1 - DAY(CURRENT_DATE), CURRENT_DATE))), NULL, 'Caisse maladie Helvetia', 'Prime d’assurance maladie', 412.35, 0, 0.00, DATEADD(DAY, 9, DATEADD(MONTH, -1, DATEADD(DAY, 1 - DAY(CURRENT_DATE), CURRENT_DATE))), 'demo', CURRENT_DATE);
INSERT INTO book_payments (pay_folder_id, pay_kind, pay_date, pay_no, pay_creditor, pay_title, pay_amount, pay_tax_rate, pay_tax, pay_payed_date, pay_mute_user, pay_mute_date)
  VALUES ((SELECT fold_id FROM invo_folders WHERE fold_name = 'Dubois (tutelle)'), 1, GREATEST(DATEADD(DAY, -4, CURRENT_DATE), DATEADD(DAY, 1 - DAY(CURRENT_DATE), CURRENT_DATE)), NULL, 'Pharmacie du Marché', 'Médicaments', 86.20, 0, 0.00, GREATEST(DATEADD(DAY, -4, CURRENT_DATE), DATEADD(DAY, 1 - DAY(CURRENT_DATE), CURRENT_DATE)), 'demo', CURRENT_DATE);
INSERT INTO book_payments (pay_folder_id, pay_kind, pay_date, pay_no, pay_creditor, pay_title, pay_amount, pay_tax_rate, pay_tax, pay_payed_date, pay_mute_user, pay_mute_date)
  VALUES ((SELECT fold_id FROM invo_folders WHERE fold_name = 'Dubois (tutelle)'), 1, DATEADD(DAY, -1, CURRENT_DATE), NULL, 'Viteos SA', 'Électricité, 3e trimestre', 148.90, 0, 0.00, NULL, 'demo', CURRENT_DATE);
