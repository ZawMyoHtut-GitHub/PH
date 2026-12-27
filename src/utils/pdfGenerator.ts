import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { File, Paths } from 'expo-file-system';
import { CalculationResult, evaluateBreakdown } from './calculationEngine';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { PRINT_FONT_BASE64 } from './printFont';
import { PYIDAUNGSU_FONT_BASE64_PART1 } from './printFontPyidaungsu1';
import { PYIDAUNGSU_FONT_BASE64_PART2 } from './printFontPyidaungsu2';
import { PYIDAUNGSU_FONT_BASE64_PART3 } from './printFontPyidaungsu3';

const PYIDAUNGSU_FONT_BASE64 =
  PYIDAUNGSU_FONT_BASE64_PART1 + PYIDAUNGSU_FONT_BASE64_PART2 + PYIDAUNGSU_FONT_BASE64_PART3;

const STORAGE_KEY = 'PENSION_HELPER_SIGNATORIES';
const HANDWRITING_FONT_KEY = 'PENSION_HELPER_USE_HANDWRITING_FONT';
let isPdfActionInProgress = false;

function decodeBase64(base64: string): Uint8Array {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  const bytes = new Uint8Array(Math.floor((base64.length * 3) / 4) - padding);
  let accumulator = 0;
  let bitCount = 0;
  let byteIndex = 0;

  for (const character of base64) {
    if (character === '=') break;
    const value = alphabet.indexOf(character);
    if (value < 0) continue;

    accumulator = (accumulator << 6) | value;
    bitCount += 6;
    if (bitCount >= 8) {
      bitCount -= 8;
      bytes[byteIndex++] = (accumulator >> bitCount) & 0xff;
      accumulator &= (1 << bitCount) - 1;
    }
  }

  return byteIndex === bytes.length ? bytes : bytes.slice(0, byteIndex);
}

interface Signatory {
  id: string;
  name: string;
}

export interface PdfOptions {
  startDate: string;
  endDate: string;
  rankAndName: string;
  result: CalculationResult;
}

function createBatchPdfFileName(optionsList: PdfOptions[]): string {
  if (optionsList.length === 1) {
    const safeName = optionsList[0].rankAndName
      .trim()
      .replace(/[\/\\:*?"<>|\u0000-\u001F]/g, '_')
      .replace(/\s+/g, '_') || 'အမည်မသိ';
    const now = new Date();
    const timestamp = [
      now.getFullYear(),
      String(now.getMonth() + 1).padStart(2, '0'),
      String(now.getDate()).padStart(2, '0'),
      '-',
      String(now.getHours()).padStart(2, '0'),
      String(now.getMinutes()).padStart(2, '0'),
      String(now.getSeconds()).padStart(2, '0'),
      String(now.getMilliseconds()).padStart(3, '0'),
    ].join('');
    return `${safeName}-${timestamp}.pdf`;
  }
  const now = new Date();
  const timestamp = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
    '-',
    String(now.getHours()).padStart(2, '0'),
    String(now.getMinutes()).padStart(2, '0'),
    String(now.getSeconds()).padStart(2, '0'),
  ].join('');
  return `Pension_Batch_${optionsList.length}_Persons-${timestamp}.pdf`;
}

export async function generateAndSharePdf(
  options: PdfOptions | PdfOptions[],
  mode: 'share' | 'print' = 'share',
  onShareReady?: () => void,
) {
  if (isPdfActionInProgress) return;

  isPdfActionInProgress = true;
  const safetyTimer = setTimeout(() => {
    isPdfActionInProgress = false;
  }, 25000);

  try {
    const optionsArray = Array.isArray(options) ? options : [options];
    if (optionsArray.length === 0) return;
    await performPdfOperation(optionsArray, mode, onShareReady);
  } finally {
    clearTimeout(safetyTimer);
    isPdfActionInProgress = false;
  }
}

async function performPdfOperation(
  optionsList: PdfOptions[],
  mode: 'share' | 'print',
  onShareReady?: () => void,
) {
  // Load signatories from storage if available
  let signatories: Signatory[] = [
    { id: '1', name: 'ဦးစိစစ်' },
    { id: '2', name: 'ဦးစစ်ဆေး' },
    { id: '3', name: 'ဦးအတည်ပြု' },
  ];
  try {
    const stored = await AsyncStorage.getItem(STORAGE_KEY);
    if (stored) {
      signatories = JSON.parse(stored);
    }
  } catch (e) {
    console.error('Failed to load signatories for PDF', e);
  }

  // Handwriting font setting (Settings toggle, default OFF: Pyidaungsu is the default print font).
  let useHandwritingFont = false;
  try {
    const storedFontSetting = await AsyncStorage.getItem(HANDWRITING_FONT_KEY);
    if (storedFontSetting !== null) {
      useHandwritingFont = storedFontSetting === 'true';
    }
  } catch {
    useHandwritingFont = false;
  }

  const now = new Date();
  const toMyanmarDigits = (value: string | number) =>
    String(value).replace(/[0-9]/g, (digit) => '၀၁၂၃၄၅၆၇၈၉'[Number(digit)]);
  const currentMonth = toMyanmarDigits(String(now.getMonth() + 1).padStart(2, '0'));
  const currentYear = toMyanmarDigits(now.getFullYear());
  const dateLine = `ရက်စွဲ  - &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;-${currentMonth}-${currentYear}`;

  const renderTableRows = (lines: CalculationResult['penLines']) => {
    return lines
      .map(
        (line) => `
      <tr>
        <td style="width: 40%; text-align: left; padding: 2px 0;">
            • ${line.startDate} မှ ${line.endDate} ထိ
            ${line.breakdownItems && line.breakdownItems.length > 0 ?
                `<span class="badge badge-success">
                    <span class="dot"></span>
                    တွက်ချက်မှုမှ
                  </span>`
                : ''}
        </td>
        <td style="width: 40%; text-align: right; padding: 2px 0; padding-right: 12px; white-space: nowrap;">${line.isFullMonth ? `${line.description} × ${line.rate.toLocaleString()}` : `${line.description} × ${line.rate.toLocaleString()} ÷ ${line.divisor}`} =</td>
        <td style="width: 20%; text-align: right; padding: 2px 0; font-weight: bold; white-space: nowrap;">${line.formattedAmount}</td>
      </tr>

    `
      )
      .join('');
  };

  const pagesHtml = optionsList
    .map((options, index) => {
      const { startDate, endDate, rankAndName, result } = options;
      const isLast = index === optionsList.length - 1;

      return `
      <div class="page-container" ${!isLast ? 'style="page-break-after: always; break-after: page;"' : ''}>
        <div class="header-right">${dateLine}</div>

        <div class="title-line">${rankAndName||"-----------------------------"} ၏ တွက်ချက်မှုစာရင်း</div>
        <div style="display: flex; justify-content: space-between; gap: 20px; margin-top: 8px; margin-bottom: 10px;">
          <div style="width:30%">
            ${(() => {
              const seenBreakdownIds = new Set<string>();
              const allBreakdowns = result.penLines
                .flatMap((line) => line.breakdownItems || [])
                .filter((item) => {
                  const key = item.id || `${item.label}|${item.operator}|${item.amount}`;
                  if (seenBreakdownIds.has(key)) return false;
                  seenBreakdownIds.add(key);
                  return true;
                });
              if (allBreakdowns.length === 0) return '';
              const breakdownTotal = evaluateBreakdown(allBreakdowns, 0);
              const breakdownTotalFormatted = breakdownTotal.toLocaleString('en-US');
              return `
                <table class="top-calc">
                  ${allBreakdowns
                    .map(
                      (item) => `
                    <tr>
                      <td style="width: 60%; text-align: right; ">${item.label}</td>
                      <td style="width: 20%; text-align: right;  font-weight: bold; white-space: nowrap;">${item.operator} ${item.amount.toLocaleString()}</td>
                    </tr>
                  `
                    )
                    .join('')}
                </table>
                <table class="top-calc">
                  <tr>
                    <td style="width: 60%; text-align: right; ">ပေါင်း</td>
                    <td class="subtotal-table" style="width: 20%; text-align: right; ">${breakdownTotalFormatted}</td>
                  </tr>
                </table>
              `;
            })()}
          </div>

          <div style="width:70%; ">
            ${result.miscItems && result.miscItems.length > 0 ? `
              <table>
                ${result.miscItems
                  .map(
                    (item) => `
                  <tr>
                    <td style="width: 60%; text-align: right; ">${item.label}</td>
                    <td style="width: 20%; text-align: right;  font-weight: bold; white-space: nowrap;">${item.operator} ${item.amount.toLocaleString()}</td>
                  </tr>
                `
                  )
                  .join('')}
              </table>
              <table>
                <tr>
                  <td style="width: 60%; text-align: right; ">ပေါင်း</td>
                  <td class="subtotal-table" style="width: 20%; text-align: right; ">${result.miscSubtotal}</td>
                </tr>
              </table>
            ` : ''}
          </div>
        </div>

        <div class="period-bold">
          ${startDate} ရက်နေ့မှ ${endDate} ရက်နေ့အထိ
        </div>

        <div class="section-heading">၁။ ပင်စင် / လစာ</div>
        <table>
          ${renderTableRows(result.penLines)}
        </table>
        <table class="subtotal-table">
          <tr>
            <td style="width: 40%; text-align: left; padding: 2px 0;">ပင်စင် စုစုပေါင်း</td>
            <td style="width: 40%; text-align: right; padding: 2px 0;"></td>
            <td style="width: 20%; text-align: right; padding: 2px 0;">${result.penSubtotal}</td>
          </tr>
        </table>

        ${result.allowanceLines.length > 0 && Number(String(result.allowanceSubtotal).replace(/,/g, '')) !== 0 ? `
        <div class="section-heading" style="margin-top: 14px;">၂။ ထောက်ပံ့ကြေး</div>
        <table>
          ${renderTableRows(result.allowanceLines)}
        </table>
        <table class="subtotal-table">
          <tr>
            <td style="width: 40%; text-align: left; padding: 2px 0;">ထောက်ပံ့ကြေး စုစုပေါင်း</td>
            <td style="width: 40%; text-align: right; padding: 2px 0;"></td>
            <td style="width: 20%; text-align: right; padding: 2px 0;">${result.allowanceSubtotal}</td>
          </tr>
        </table>
        ` : ''}



        <table style="width:40%; margin-left: 10px; margin-top: 14px;">

            <tr >
                <td style="width: 40%; text-align: left; padding: 3px 0;">ပင်စင်</td>
                <td style="width: 20%; text-align: right; padding: 3px 0;">${result.penSubtotal||'-'}</td>
            </tr>
            ${result.allowanceLines.length > 0 && Number(String(result.allowanceSubtotal).replace(/,/g, '')) !== 0 ? `
            <tr >
                <td style="width: 40%; text-align: left; padding: 3px 0;">ထောက်ပံ့ကြေး</td>
                <td style="width: 20%; text-align: right; padding: 3px 0;">${result.allowanceSubtotal||'-'}</td>
            </tr>
            ` : ''}
            ${result.miscItems && result.miscItems.length > 0 ? `
                <tr >
                  <td style="width: 40%; text-align: left; padding: 3px 0;">ဆုငွေ(သို့)အခြား</td>
                  <td style="width: 20%; text-align: right; padding: 3px 0;">${result.miscSubtotal}</td>
                </tr>
            ` : ''}
            <tr class="grand-total-table">
                <td style="width: 40%; text-align: left; padding: 3px 0;">စုစုပေါင်း ခွင့်ပြုငွေ</td>
                <td style="width: 20%; text-align: right; padding: 3px 0;">${result.grandTotal}</td>
            </tr>
        </table>

        <div class="signatories-container">
          ${signatories
            .map(
              (sig) => `
            <div class="signatory-box">
              <br><br><br>
              <div>${sig.name || 'အမည်'}</div>
            </div>
          `
            )
            .join('')}
        </div>
      </div>
    `;
    })
    .join('');

  // Print/PDF only: default Pyidaungsu prints in black; the handwriting
  // font (Z09-LatYaySat) prints in pure blue. Font and colors derive from
  // the same toggle value so they can never mismatch. If the embedded
  // font data is missing/invalid, fall back to the previous font stack.
  const chosenPrintFont = useHandwritingFont
    ? { name: 'Z09-LatYaySat', base64: PRINT_FONT_BASE64 }
    : { name: 'Pyidaungsu', base64: PYIDAUNGSU_FONT_BASE64 };
  const printColors = useHandwritingFont
    ? {
        text: '#0000FF',
        rule: '#0000FF',
        subtotalRule: '#6666FF',
        badgeBackground: '#E6E6FF',
        badgeText: '#0000FF',
      }
    : {
        text: '#000000',
        rule: '#000000',
        subtotalRule: '#9E9E9E',
        badgeBackground: '#EEEEEE',
        badgeText: '#000000',
      };
  const printFontFace =
    chosenPrintFont.base64 && chosenPrintFont.base64.length > 1000
      ? `@font-face { font-family: '${chosenPrintFont.name}'; src: url(data:font/ttf;base64,${chosenPrintFont.base64}) format('truetype'); font-weight: normal; font-style: normal; }`
      : '';

  const htmlContent = `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8">
        <style>
          ${printFontFace}
          body {
            font-family: '${chosenPrintFont.name}', 'Noto Sans Myanmar', 'Myanmar Text', sans-serif;
            font-size: 13px;
            line-height: 1.5;
            color: ${printColors.text};
            margin: 0;
            padding: 0;
          }
          .page-container {
            padding: 40px;
            box-sizing: border-box;
            position: relative;
            min-height: 100vh;
          }
          .header-right {
            text-align: right;
            font-weight: bold;
          }
            .top-calc {
                font-size:13px;
                padding:0;
                margin:0;
            }
          .title-line {
            line-height: 1.4;
            font-weight: bold;
            font-size: 13px;
            margin-bottom: 10px;
          }
          .period-bold {
            line-height: 1.4;
            font-weight: bold;
            font-size: 13px;
            margin: 10px 0;
            text-decoration: underline;
          }
          .section-heading {
            line-height: 1.4;
            font-weight: bold;
            margin-top: 5px;
            margin-bottom: 3px;
          }
          table {
            line-height: 1.5;
            width: 100%;
            border-collapse: collapse;
            margin-left: 10px;
          }
          td {
            line-height: 1.5;
          }
          .subtotal-table {
            width: 100%;
            border-collapse: collapse;
            margin-top: 6px;
            border-top: 1px solid ${printColors.subtotalRule};
            font-weight: bold;
            padding-top: 4px;
            margin-left: 10px;
          }
          .grand-total-table {
            width: 100%;
            border-collapse: collapse;
            margin-top: 14px;
            border-top: 2px solid ${printColors.rule};
            border-bottom: 2px solid ${printColors.rule};
            font-weight: bold;
            font-size: 13px;
            padding: 6px 0;
            margin-left: 10px;
          }
          .signatories-container {
            position: absolute;
            bottom: 30px;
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
      .badge {
            display: inline-flex;
            align-items: center;
            gap: 6px;
            padding: 4px 12px;
            font-size: 10px;
            font-weight: 600;
            border-radius: 9999px;
            letter-spacing: 0.2px;
          }
          .dot {
            width: 7px;
            height: 7px;
            border-radius: 50%;
            background-color: currentColor;
          }
          .badge-success {
            background-color: ${printColors.badgeBackground};
            color: ${printColors.badgeText};
          }
        </style>
      </head>
      <body>
        ${pagesHtml}
      </body>
    </html>
  `;

  try {
    if (mode === 'print') {
      await Print.printAsync({ html: htmlContent });
      return;
    }

    if (!(await Sharing.isAvailableAsync())) {
      throw new Error('ဤစက်တွင် ဖိုင်မျှဝေခြင်းကို မရရှိနိုင်ပါ။');
    }

    const generatedPdf = await Print.printToFileAsync({ html: htmlContent, base64: true });
    if (!generatedPdf.base64) {
      throw new Error('PDF ဖိုင်အချက်အလက်ကို မရရှိပါ။');
    }

    const shareablePdf = new File(Paths.cache, createBatchPdfFileName(optionsList));
    shareablePdf.create();
    await shareablePdf.write(decodeBase64(generatedPdf.base64));

    onShareReady?.();
    await Sharing.shareAsync(shareablePdf.uri, {
      mimeType: 'application/pdf',
      dialogTitle: 'PDF ကို မျှဝေရန်',
      UTI: '.pdf',
    });
  } catch (error) {
    console.error('PDF export error:', error);
    throw error;
  }
}
