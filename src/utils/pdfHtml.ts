import type { CalculationResult } from './calculationEngine';

export interface CalculationSheetDocument {
  startDate: string;
  endDate: string;
  rankAndName: string;
  result: CalculationResult;
}

interface Signatory {
  id: string;
  name: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function createCalculationSheetsHtml(
  documents: CalculationSheetDocument[],
  signatories: Signatory[],
  dateLine: string,
): string {
  const renderTableRows = (lines: CalculationResult['penLines']) =>
    lines
      .map(
        (line) => `
          <tr>
            <td style="width: 40%; text-align: left; padding: 4px 0;">• ${escapeHtml(line.startDate)} မှ ${escapeHtml(line.endDate)} ထိ</td>
            <td style="width: 40%; text-align: right; padding: 4px 0; padding-right: 12px; white-space: nowrap;">${line.isFullMonth ? `${escapeHtml(line.description)} × ${line.rate.toLocaleString()}` : `${escapeHtml(line.description)} × ${line.rate.toLocaleString()} ÷ ${line.divisor}`} =</td>
            <td style="width: 20%; text-align: right; padding: 4px 0; font-weight: bold; white-space: nowrap;">${escapeHtml(line.formattedAmount)}</td>
          </tr>
        `,
      )
      .join('');

  const renderDocument = (document: CalculationSheetDocument) => {
    const { startDate, endDate, rankAndName, result } = document;
    const title = rankAndName.trim()
      ? `${escapeHtml(rankAndName.trim())} ၏ ပင်စင်တွက်ချက်မှုစာရင်း`
      : 'ပင်စင်တွက်ချက်မှုစာရင်း';

    return `
      <section class="document-page">
        <div class="header-right">${dateLine}</div>
        <div class="title-line">${title}</div>
        <div class="period-bold">
          ${escapeHtml(startDate)} ရက်နေ့မှ ${escapeHtml(endDate)} ရက်နေ့အထိ
        </div>

        <div class="section-heading">၁။ ပင်စင် / လစာ</div>
        <table>
          ${renderTableRows(result.penLines)}
        </table>
        <table class="subtotal-table">
          <tr>
            <td style="width: 40%; text-align: left; padding: 4px 0;">ပင်စင် စုစုပေါင်း</td>
            <td style="width: 40%; text-align: right; padding: 4px 0;"></td>
            <td style="width: 20%; text-align: right; padding: 4px 0;">${escapeHtml(result.penSubtotal)}</td>
          </tr>
        </table>

        <div class="section-heading allowance-heading">၂။ ထောက်ပံ့ကြေး</div>
        <table>
          ${renderTableRows(result.allowanceLines)}
        </table>
        <table class="subtotal-table">
          <tr>
            <td style="width: 40%; text-align: left; padding: 4px 0;">ထောက်ပံ့ကြေး စုစုပေါင်း</td>
            <td style="width: 40%; text-align: right; padding: 4px 0;"></td>
            <td style="width: 20%; text-align: right; padding: 4px 0;">${escapeHtml(result.allowanceSubtotal)}</td>
          </tr>
        </table>

        <table class="grand-total-table">
          <tr>
            <td style="width: 40%; text-align: left; padding: 6px 0;">စုစုပေါင်း ခွင့်ပြုငွေ</td>
            <td style="width: 40%; text-align: right; padding: 6px 0;"></td>
            <td style="width: 20%; text-align: right; padding: 6px 0;">${escapeHtml(result.grandTotal)}</td>
          </tr>
        </table>

        <div class="signatories-container">
          ${signatories
            .map(
              (signatory) => `
                <div class="signatory-box">
                  <br><br><br>
                  <div>${escapeHtml(signatory.name || 'အမည်')}</div>
                </div>
              `,
            )
            .join('')}
        </div>
      </section>
    `;
  };

  return `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8">
        <style>
          @page {
            size: A4;
            margin: 0;
          }
          body {
            font-family: 'Noto Sans Myanmar', 'Myanmar Text', sans-serif;
            font-size: 14px;
            color: #000;
            margin: 0;
            line-height: 1.6;
          }
          .document-page {
            position: relative;
            box-sizing: border-box;
            min-height: 297mm;
            padding: 40px;
            page-break-after: always;
            break-after: page;
          }
          .document-page:last-child {
            page-break-after: auto;
            break-after: auto;
          }
          .header-right {
            text-align: right;
            font-weight: bold;
            margin-bottom: 20px;
          }
          .title-line {
            font-weight: bold;
            font-size: 16px;
            margin-bottom: 15px;
          }
          .period-bold {
            font-weight: bold;
            font-size: 15px;
            margin: 15px 0;
            text-decoration: underline;
          }
          .section-heading {
            font-weight: bold;
            margin-top: 15px;
            margin-bottom: 5px;
          }
          .allowance-heading {
            margin-top: 20px;
          }
          table {
            width: 100%;
            border-collapse: collapse;
            margin-left: 10px;
          }
          .subtotal-table {
            width: 100%;
            border-collapse: collapse;
            margin-top: 6px;
            border-top: 1px solid #000;
            font-weight: bold;
            padding-top: 4px;
            margin-left: 10px;
          }
          .grand-total-table {
            width: 100%;
            border-collapse: collapse;
            margin-top: 25px;
            border-top: 2px solid #000;
            border-bottom: 2px solid #000;
            font-weight: bold;
            font-size: 16px;
            padding: 8px 0;
            margin-left: 10px;
          }
          .signatories-container {
            position: absolute;
            bottom: 40px;
            left: 40px;
            right: 40px;
            display: flex;
            justify-content: space-around;
            text-align: center;
            font-size: 13px;
          }
          .signatory-box {
            width: 22%;
          }
        </style>
      </head>
      <body>
        ${documents.map(renderDocument).join('')}
      </body>
    </html>
  `;
}
