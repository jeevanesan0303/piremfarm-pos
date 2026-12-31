import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { Order } from '../types';

type SalesPdfOptions = {
  storeName: string;
  rows: Order[];
  from: string;
  to: string;
  type: string;
  search: string;
};

const lkr = (value: number): string =>
  'LKR ' + value.toLocaleString('en-LK', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

export function downloadSalesPdf({ storeName, rows, from, to, type, search }: SalesPdfOptions): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const width = doc.internal.pageSize.getWidth();
  const height = doc.internal.pageSize.getHeight();
  const margin = 12;
  const availableWidth = width - margin * 2;
  const paid = (order: Order) => Number(order.paidAmount ?? order.total);
  const balance = (order: Order) => Math.max(0, order.total - paid(order));
  const totalSales = rows.reduce((sum, order) => sum + order.total, 0);
  const totalPaid = rows.reduce((sum, order) => sum + paid(order), 0);
  const totalDue = rows.reduce((sum, order) => sum + balance(order), 0);
  const status = (order: Order) =>
    order.paymentStatus === 'Paid' ? 'Paid' :
    order.paymentStatus === 'Partially Paid' ? 'Part paid' : 'Unpaid';
  const period = from && to ? from + ' to ' + to : from ? 'From ' + from : to ? 'Through ' + to : 'All dates';
  const saleType = type === 'Wholesale' ? 'Egg supply' : type;
  const now = new Date();
  const stamp = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Colombo', dateStyle: 'medium', timeStyle: 'short',
  }).format(now);

  doc.setProperties({ title: storeName + ' - Sales report', author: storeName });
  doc.setFillColor(190, 32, 38);
  doc.rect(0, 0, width, 3, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(39, 33, 30);
  doc.setFontSize(18);
  const brandLines = doc.splitTextToSize(storeName, availableWidth);
  doc.text(brandLines, margin, 15);
  let y = 15 + brandLines.length * 7;
  doc.setFontSize(13);
  doc.text('Sales report', margin, y);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(95, 88, 83);
  y += 6;
  doc.text('Period: ' + period + '  |  Type: ' + saleType, margin, y);
  y += 5;
  doc.text('Generated: ' + stamp + ' (Sri Lanka time)', margin, y);
  if (search.trim()) {
    y += 5;
    const lines = doc.splitTextToSize('Search: ' + search.trim().slice(0, 160), availableWidth);
    doc.text(lines, margin, y);
    y += (lines.length - 1) * 4;
  }
  y += 5;

  const metrics = [
    ['Completed bills', String(rows.length)],
    ['Total sales', lkr(totalSales)],
    ['Paid', lkr(totalPaid)],
    ['Outstanding', lkr(totalDue)],
  ];
  const gap = 3;
  const cardWidth = (availableWidth - gap * 3) / 4;
  metrics.forEach(([label, value], index) => {
    const x = margin + index * (cardWidth + gap);
    doc.setFillColor(255, 248, 224);
    doc.setDrawColor(234, 220, 178);
    doc.roundedRect(x, y, cardWidth, 18, 2, 2, 'FD');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(95, 88, 83);
    doc.text(label, x + 4, y + 6);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(39, 33, 30);
    doc.setFontSize(12);
    doc.text(value, x + 4, y + 13, { maxWidth: cardWidth - 8 });
  });

  autoTable(doc, {
    startY: y + 24,
    margin: { top: 13, left: margin, right: margin, bottom: 17 },
    head: [['Invoice', 'Date', 'Customer / Shop', 'Type', 'Total', 'Paid', 'Balance', 'Payment']],
    body: rows.length ? rows.map(order => [
      order.id, order.date, order.customerName || order.shopName || 'Walk-in Customer',
      order.saleType === 'Wholesale' ? 'Egg supply' : 'Retail',
      lkr(order.total), lkr(paid(order)), lkr(balance(order)), status(order),
    ]) : [[{ content: 'No matching bills for the selected filters.', colSpan: 8 }]],
    foot: [['Total', '', '', '', lkr(totalSales), lkr(totalPaid), lkr(totalDue), '']],
    showFoot: 'lastPage',
    showHead: 'everyPage',
    theme: 'grid',
    styles: { font: 'helvetica', fontSize: 8.5, cellPadding: 2.5, overflow: 'linebreak', valign: 'middle' },
    headStyles: { fillColor: [190, 32, 38], textColor: [255, 255, 255], fontStyle: 'bold' },
    footStyles: { fillColor: [255, 240, 190], textColor: [39, 33, 30], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [251, 249, 243] },
    columnStyles: { 4: { halign: 'right' }, 5: { halign: 'right' }, 6: { halign: 'right' } },
  });
  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    doc.setPage(page);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(110, 103, 96);
    doc.setDrawColor(223, 216, 208);
    doc.line(margin, height - 13, width - margin, height - 13);
    doc.text('Sales report | Completed invoices', margin, height - 8);
    doc.text('Page ' + page + ' of ' + pages, width - margin, height - 8, { align: 'right' });
  }
  doc.save('pirem-farm-sales-report-' + now.toISOString().slice(0, 10) + '.pdf');
}
