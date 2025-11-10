// prisma/seed.ts
import { PrismaClient } from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';

const prisma = new PrismaClient();

// ✅ Helper: Safely extract numeric values from multiple formats
function parseNumeric(value: any): number | null {
  if (value == null) return null;
  if (typeof value === 'number') return value;
  if (typeof value === 'string' && !isNaN(parseFloat(value))) return parseFloat(value);
  if (typeof value === 'object') {
    if ('$numberDecimal' in value) return parseFloat(value.$numberDecimal);
    if ('$numberDouble' in value) return parseFloat(value.$numberDouble);
    if ('$numberLong' in value) return parseFloat(value.$numberLong);
    if ('value' in value) return parseNumeric(value.value);
  }
  return null;
}

// ✅ Helper: Map Sachkonto code to category name
function mapSachkontoToCategory(sachkonto: any): string {
  if (!sachkonto) return 'Other';
  const code = String(sachkonto);
  if (code.startsWith('44')) return 'Consulting';
  if (code.startsWith('49')) return 'Software';
  if (code.startsWith('34')) return 'Materials';
  if (code.startsWith('42')) return 'Logistics';
  if (code.startsWith('30')) return 'Maintenance';
  return 'Other';
}

async function main() {
  console.log('🚀 Starting data seeding...');

  // Load JSON data
  const jsonPath = path.join(__dirname, '../data/Analytics_Test_Data.json');
  const jsonData = JSON.parse(fs.readFileSync(jsonPath, 'utf-8'));

  console.log(`📄 Found ${jsonData.length} records to process`);

  // Create default organization
  const organization = await prisma.organization.create({
    data: { name: 'Buchhaltung' },
  });
  console.log('🏢 Created organization');

  let successCount = 0;
  let errorCount = 0;

  for (const record of jsonData) {
    try {
      const llmData = record.extractedData?.llmData;
      if (!llmData) {
        console.warn(`⚠ No LLM data for record ${record._id}`);
        errorCount++;
        continue;
      }

      // 🧾 Vendor Info
      const vendorName = llmData.vendor?.value?.vendorName?.value || 'Unknown Vendor';
      const vendorAddress = llmData.vendor?.value?.vendorAddress?.value;
      const vendorTaxId = llmData.vendor?.value?.vendorTaxId?.value;

      const vendor = await prisma.vendor.upsert({
        where: { name: vendorName },
        update: {},
        create: {
          name: vendorName,
          address: vendorAddress,
          taxId: vendorTaxId,
        },
      });

      // 📅 Invoice Info
      const invoiceNumber = llmData.invoice?.value?.invoiceId?.value;
      const invoiceDate = llmData.invoice?.value?.invoiceDate?.value
        ? new Date(llmData.invoice.value.invoiceDate.value)
        : null;
      const deliveryDate = llmData.invoice?.value?.deliveryDate?.value
        ? new Date(llmData.invoice.value.deliveryDate.value)
        : null;
      const dueDate = llmData.payment?.value?.dueDate?.value
        ? new Date(llmData.payment.value.dueDate.value)
        : null;

      // 💰 Financial Info
      const subTotal = parseNumeric(llmData.summary?.value?.subTotal);
      const totalTax = parseNumeric(llmData.summary?.value?.totalTax);
      const invoiceTotal = Math.abs(
        parseNumeric(llmData.summary?.value?.invoiceTotal) || 0
      );

      if (!invoiceTotal) {
        errorCount++;
        continue;
      }

      const invoice = await prisma.invoice.create({
        data: {
          documentId: record._id,
          organizationId: organization.id,
          vendorId: vendor.id,
          invoiceNumber,
          invoiceDate,
          deliveryDate,
          dueDate,
          subTotal,
          totalTax,
          invoiceTotal,
          fileName: record.name,
          fileSize: parseInt(record.fileSize.$numberLong),
          fileType: record.fileType,
          filePath: record.filePath,
          status: record.status,
          isValidated: false,
        },
      });

      // 🧮 Extract line items
      const extractLineItems = (data: any): any[] => {
        if (!data) return [];
        if (data.items?.value) return Object.values(data.items.value);
        if (data.items) return Object.values(data.items);
        if (data.value?.items?.value) return Object.values(data.value.items.value);
        if (data.value?.items) return Object.values(data.value.items);
        return [];
      };

      const itemsArray = extractLineItems(llmData.lineItems);

      for (const rawItem of itemsArray) {
        const item = (rawItem as any)?.value || rawItem;
        if (!item) continue;

        const description = item.description?.value?.toLowerCase() || '';
        const sachkonto = item.Sachkonto?.value;
        const category = mapSachkontoToCategory(sachkonto);

        const quantity = parseNumeric(item.quantity?.value);
        const unitPrice = parseNumeric(item.unitPrice?.value);
        const totalAmount =
          parseNumeric(item.totalPrice?.value) ??
          (quantity && unitPrice ? quantity * unitPrice : null);

        await prisma.lineItem.create({
          data: {
            invoiceId: invoice.id,
            description: item.description?.value || null,
            quantity,
            unitPrice,
            totalAmount,
            taxRate: parseNumeric(item.vatRate?.value),
            taxAmount: parseNumeric(item.vatAmount?.value),
            category,
          },
        });
      }

      // 💳 Add Payment Term
      if (dueDate) {
        await prisma.paymentTerm.create({
          data: {
            invoiceId: invoice.id,
            dueDate,
            paymentMethod: 'Bank Transfer',
            bankDetails: 'Default Account',
          },
        });
      }

      successCount++;
      if (successCount % 10 === 0) console.log(`✓ Processed ${successCount} records...`);
    } catch (error) {
      errorCount++;
      console.error(`✗ Error processing record ${record._id}:`, error);
    }
  }

  console.log(`
✅ Seeding complete!
✓ Successfully created: ${successCount} invoices
✗ Errors: ${errorCount}
`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
