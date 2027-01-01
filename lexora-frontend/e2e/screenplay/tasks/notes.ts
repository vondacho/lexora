/** What a scenario learns along the way and checks later. */
export interface OfficeNotes {
  folderName: string;
  folderPath: string;
  sessionAmount: string;
  invoiceAmount: string;
  invoiceReference: string;
  requestReference: string;
  recoveryCode: string;
  sessionToken: string;
  apiToken: string;
  pdf: { content: string; status: number; contentType: string; start: string };
}
