import { By, PageElement, PageElements, Text } from '@serenity-js/web';
import { includes } from '@serenity-js/assertions';

/** « Documents payés ». */
export const PaidDocuments = {
  rowsOf: (folderName: string) => PageElements.located(By.role('row')).where(Text, includes(folderName)).describedAs(`the rows of ${folderName}`),
  rowOf: (folderName: string) => PageElements.located(By.role('row')).where(Text, includes(folderName)).first().describedAs(`the row of ${folderName}`),
  kind: (label: string) => PageElement.located(By.role('button', { name: label, exact: true })).describedAs(`the « ${label} » filter`),
  link: (reference: string, folderName: string) =>
    PageElement.located(By.role('link', { name: reference }))
      .of(PageElements.located(By.role('row')).where(Text, includes(folderName)).first())
      .describedAs(`the link ${reference}`),
};
