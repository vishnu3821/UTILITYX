import type { ComputeFn, ResultValue } from '../types';
import { num, str, bool, fmt, money } from './helpers';

const budget: ComputeFn = (input) => {
  const income = num(input, 'income');
  let needs = num(input, 'needs', 50);
  let wants = num(input, 'wants', 30);
  if (income <= 0) return { error: 'Enter a monthly income greater than zero.' };
  if (needs < 0 || wants < 0) return { error: 'Percentages cannot be negative.' };
  if (needs + wants > 100) return { error: 'Needs and wants together cannot exceed 100%.' };
  const savings = 100 - needs - wants;
  return {
    values: [
      { label: 'Needs', value: money((income * needs) / 100), primary: true, hint: `${fmt(needs)}% — rent, food, bills, transport` },
      { label: 'Wants', value: money((income * wants) / 100), hint: `${fmt(wants)}% — dining out, hobbies, subscriptions` },
      { label: 'Savings & debt payoff', value: money((income * savings) / 100), hint: `${fmt(savings)}% — emergency fund, investments` },
      { label: 'Monthly income', value: money(income) },
    ],
    table: {
      columns: ['Category', 'Percent', 'Amount per month', 'Amount per year'],
      rows: [
        ['Needs', `${fmt(needs)}%`, money((income * needs) / 100), money((income * needs) / 100 * 12)],
        ['Wants', `${fmt(wants)}%`, money((income * wants) / 100), money((income * wants) / 100 * 12)],
        ['Savings', `${fmt(savings)}%`, money((income * savings) / 100), money((income * savings) / 100 * 12)],
      ],
    },
    note: 'The classic 50/30/20 rule suggests 50% needs, 30% wants and 20% savings.',
  };
};

const profitMargin: ComputeFn = (input) => {
  const cost = num(input, 'cost');
  const price = num(input, 'price');
  const quantity = num(input, 'quantity', 1);
  const cur = str(input, 'currency', '$');
  if (cost < 0 || price < 0) return { error: 'Cost and price cannot be negative.' };
  if (cost === 0 && price === 0) return { error: 'Enter a cost or selling price.' };
  const profit = price - cost;
  const margin = price > 0 ? (profit / price) * 100 : NaN;
  const markup = cost > 0 ? (profit / cost) * 100 : NaN;
  return {
    values: [
      { label: 'Profit per unit', value: money(profit, cur), primary: true },
      { label: 'Profit margin', value: Number.isFinite(margin) ? `${fmt(margin, 2)}%` : '—', hint: 'Profit ÷ selling price' },
      { label: 'Markup', value: Number.isFinite(markup) ? `${fmt(markup, 2)}%` : '—', hint: 'Profit ÷ cost' },
      { label: 'Total profit', value: money(profit * quantity, cur), hint: `${fmt(quantity)} units` },
      { label: 'Total revenue', value: money(price * quantity, cur) },
      { label: 'Total cost', value: money(cost * quantity, cur) },
    ],
  };
};

const discount: ComputeFn = (input) => {
  const mode = str(input, 'mode', 'forward');
  const price = num(input, 'price');
  const d = num(input, 'discount');
  if (price < 0) return { error: 'Price cannot be negative.' };
  if (d < 0 || d > 100) return { error: 'Discount must be between 0 and 100%.' };
  if (mode === 'reverse') {
    if (d >= 100) return { error: 'Discount must be less than 100% to find the original price.' };
    const original = price / (1 - d / 100);
    return {
      values: [
        { label: 'Original price', value: money(original), primary: true },
        { label: 'Amount saved', value: money(original - price) },
        { label: 'Sale price', value: money(price) },
      ],
    };
  }
  const saving = (price * d) / 100;
  return {
    values: [
      { label: 'Sale price', value: money(price - saving), primary: true },
      { label: 'You save', value: money(saving) },
      { label: 'Discount', value: `${fmt(d, 2)}%` },
    ],
  };
};

const incomeTax: ComputeFn = (input) => {
  const income = num(input, 'income');
  const deductions = num(input, 'deductions');
  const rate = num(input, 'rate');
  const surcharge = num(input, 'surcharge');
  if (income < 0 || deductions < 0) return { error: 'Income and deductions cannot be negative.' };
  if (rate < 0 || rate > 100) return { error: 'Tax rate must be between 0 and 100%.' };
  const taxable = Math.max(0, income - deductions);
  const baseTax = (taxable * rate) / 100;
  const sur = (baseTax * surcharge) / 100;
  const tax = baseTax + sur;
  const net = income - tax;
  return {
    values: [
      { label: 'Estimated tax', value: money(tax), primary: true },
      { label: 'Taxable income', value: money(taxable), hint: 'Gross income minus deductions' },
      { label: 'Income after tax', value: money(net) },
      { label: 'Effective tax rate', value: income > 0 ? `${fmt((tax / income) * 100, 2)}%` : '—', hint: 'Tax ÷ gross income' },
      { label: 'Surcharge / cess', value: money(sur) },
    ],
    note: 'A flat-rate estimate. Real income tax usually uses slabs; use your applicable rate.',
  };
};

const salary: ComputeFn = (input) => {
  const gross = num(input, 'gross');
  const basicPct = num(input, 'basicPct', 50);
  const pfPct = num(input, 'pfPct', 12);
  const profTax = num(input, 'profTax', 0);
  const taxRate = num(input, 'taxRate', 0);
  if (gross <= 0) return { error: 'Enter a gross annual salary greater than zero.' };
  if (basicPct < 0 || basicPct > 100) return { error: 'Basic percentage must be between 0 and 100.' };
  const basic = (gross * basicPct) / 100;
  const pfAnnual = (basic * pfPct) / 100;
  const profAnnual = profTax * 12;
  const taxAnnual = (gross * taxRate) / 100;
  const annualNet = gross - pfAnnual - profAnnual - taxAnnual;
  return {
    values: [
      { label: 'Monthly take-home', value: money(annualNet / 12), primary: true },
      { label: 'Annual take-home', value: money(annualNet) },
      { label: 'Monthly gross', value: money(gross / 12) },
      { label: 'PF contribution (employee)', value: money(pfAnnual / 12) + ' / month' },
      { label: 'Professional tax', value: money(profTax) + ' / month' },
      { label: 'Income tax', value: money(taxAnnual / 12) + ' / month' },
    ],
    table: {
      columns: ['Component', 'Monthly', 'Yearly'],
      rows: [
        ['Gross salary', money(gross / 12), money(gross)],
        ['Basic (for reference)', money(basic / 12), money(basic)],
        ['Provident fund', money(pfAnnual / 12), money(pfAnnual)],
        ['Professional tax', money(profTax), money(profAnnual)],
        ['Income tax', money(taxAnnual / 12), money(taxAnnual)],
        ['Net take-home', money(annualNet / 12), money(annualNet)],
      ],
    },
    note: 'Simplified estimate. Employer PF contributions and other benefits are not included.',
  };
};

const breakEven: ComputeFn = (input) => {
  const fixed = num(input, 'fixed');
  const variable = num(input, 'variable');
  const price = num(input, 'price');
  const expected = num(input, 'expected');
  if (fixed < 0 || variable < 0 || price < 0) return { error: 'Values cannot be negative.' };
  const contribution = price - variable;
  if (contribution <= 0) return { error: 'Selling price must be greater than the variable cost per unit, otherwise you never break even.' };
  const units = fixed / contribution;
  const revenue = units * price;
  const values: ResultValue[] = [
    { label: 'Break-even point', value: `${fmt(Math.ceil(units), 0)} units`, primary: true, hint: `Exact: ${fmt(units, 2)} units` },
    { label: 'Break-even revenue', value: money(revenue) },
    { label: 'Contribution margin per unit', value: money(contribution) },
    { label: 'Contribution margin ratio', value: `${fmt((contribution / price) * 100, 1)}%` },
  ];
  if (expected > 0) {
    values.push({ label: 'Expected profit', value: money(expected * contribution - fixed), hint: `At ${fmt(expected)} units` });
    values.push({ label: 'Margin of safety', value: `${fmt(((expected - units) / expected) * 100, 1)}%` });
  }
  return { values, note: 'Fixed costs are covered once enough units are sold to cover them.' };
};

const shoppingDiscount: ComputeFn = (input) => {
  const price = num(input, 'price');
  const d1 = num(input, 'discount1');
  const d2 = num(input, 'discount2');
  const tax = num(input, 'tax');
  if (price < 0) return { error: 'Price cannot be negative.' };
  if (d1 < 0 || d1 > 100 || d2 < 0 || d2 > 100) return { error: 'Discounts must be between 0 and 100%.' };
  if (tax < 0) return { error: 'Tax cannot be negative.' };
  const afterFirst = price * (1 - d1 / 100);
  const afterSecond = afterFirst * (1 - d2 / 100);
  const taxAmount = (afterSecond * tax) / 100;
  const finalPrice = afterSecond + taxAmount;
  const totalSaved = price - afterSecond;
  return {
    values: [
      { label: 'Final price', value: money(finalPrice), primary: true },
      { label: 'You save', value: money(totalSaved), hint: price > 0 ? `${fmt((totalSaved / price) * 100, 1)}% off the original price` : undefined },
      { label: 'Price after discounts', value: money(afterSecond) },
      { label: 'Tax added', value: money(taxAmount) },
      { label: 'Effective discount', value: price > 0 ? `${fmt((totalSaved / price) * 100, 2)}%` : '—' },
    ],
    note: 'The second discount is applied to the price after the first discount, like most store offers.',
  };
};

const fuelCost: ComputeFn = (input) => {
  const distance = num(input, 'distance');
  const dUnit = str(input, 'distanceUnit', 'km');
  const efficiency = num(input, 'efficiency');
  const eUnit = str(input, 'efficiencyUnit', 'kmpl');
  const price = num(input, 'price');
  const cur = str(input, 'currency', '$');
  if (distance < 0 || efficiency <= 0 || price < 0) return { error: 'Enter a valid distance, efficiency greater than zero, and fuel price.' };
  let litres: number;
  if (eUnit === 'kmpl') litres = distance / efficiency;
  else if (eUnit === 'l100km') litres = (distance / 100) * efficiency;
  else {
    // mpg (US): miles per US gallon
    const gallons = distance / efficiency;
    litres = gallons * 3.785411784;
  }
  const cost = litres * price;
  return {
    values: [
      { label: 'Estimated fuel cost', value: money(cost, cur), primary: true },
      { label: 'Fuel needed', value: `${fmt(litres, 2)} litres (${fmt(litres / 3.785411784, 2)} US gallons)` },
      { label: 'Cost per ' + dUnit, value: money(cost / distance, cur, 3) },
      { label: 'Cost per 100 ' + dUnit, value: money((cost / distance) * 100, cur) },
    ],
    note: `Based on ${fmt(distance)} ${dUnit} at ${fmt(efficiency)} ${eUnit === 'kmpl' ? 'km/L' : eUnit === 'l100km' ? 'L/100 km' : 'mpg'} and ${money(price, cur)} per litre.`,
  };
};

const tripExpense: ComputeFn = (input) => {
  const distance = num(input, 'distance');
  const mileage = num(input, 'mileage');
  const tolls = num(input, 'tolls');
  const food = num(input, 'food');
  const lodging = num(input, 'lodging');
  const nights = num(input, 'nights');
  const people = Math.max(1, Math.round(num(input, 'people', 1)));
  const cur = str(input, 'currency', '$');
  if ([distance, mileage, tolls, food, lodging, nights].some((v) => v < 0)) return { error: 'Values cannot be negative.' };
  const fuel = distance * mileage;
  const foodTotal = food * people * (nights + 1);
  const lodgingTotal = lodging * nights;
  const total = fuel + tolls + foodTotal + lodgingTotal;
  return {
    values: [
      { label: 'Total trip cost', value: money(total, cur), primary: true },
      { label: 'Cost per person', value: money(total / people, cur), hint: `${people} ${people === 1 ? 'person' : 'people'}` },
      { label: 'Vehicle cost', value: money(fuel, cur) },
      { label: 'Food', value: money(foodTotal, cur), hint: `${fmt(people)} people × ${nights + 1} days` },
      { label: 'Lodging', value: money(lodgingTotal, cur) },
      { label: 'Tolls & parking', value: money(tolls, cur) },
    ],
    table: {
      columns: ['Category', 'Total', 'Per person'],
      rows: [
        ['Vehicle', money(fuel, cur), money(fuel / people, cur)],
        ['Tolls & parking', money(tolls, cur), money(tolls / people, cur)],
        ['Food', money(foodTotal, cur), money(foodTotal / people, cur)],
        ['Lodging', money(lodgingTotal, cur), money(lodgingTotal / people, cur)],
        ['Total', money(total, cur), money(total / people, cur)],
      ],
    },
  };
};

const billSplit: ComputeFn = (input) => {
  const bill = num(input, 'bill');
  const tip = num(input, 'tip');
  const people = Math.max(1, Math.round(num(input, 'people', 1)));
  const roundUp = bool(input, 'roundUp');
  const cur = str(input, 'currency', '$');
  if (bill < 0 || tip < 0) return { error: 'Bill and tip cannot be negative.' };
  const tipAmount = (bill * tip) / 100;
  const total = bill + tipAmount;
  let perPerson = total / people;
  if (roundUp) perPerson = Math.ceil(perPerson);
  const collected = perPerson * people;
  return {
    values: [
      { label: 'Each person pays', value: money(perPerson, cur), primary: true },
      { label: 'Total with tip', value: money(total, cur) },
      { label: 'Tip amount', value: money(tipAmount, cur) },
      { label: 'Bill before tip', value: money(bill, cur) },
    ],
    note: roundUp
      ? `${people} × ${money(perPerson, cur)} = ${money(collected, cur)} collected (${money(collected - total, cur)} extra if everyone rounds up).`
      : `Split equally between ${people} ${people === 1 ? 'person' : 'people'}.`,
  };
};

const electricity: ComputeFn = (input) => {
  const rate = num(input, 'rate');
  const cur = str(input, 'currency', '$');
  const lines = str(input, 'appliances')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (!lines.length) return { error: 'Add at least one appliance line: name, watts, hours per day.' };
  if (rate < 0) return { error: 'Rate cannot be negative.' };
  const rows: (string | number)[][] = [];
  const errors: string[] = [];
  let dailyKwh = 0;
  lines.forEach((line, idx) => {
    const parts = line.split(',').map((p) => p.trim());
    const watts = Number(parts[1]);
    const hours = Number(parts[2]);
    if (parts.length < 3 || !Number.isFinite(watts) || !Number.isFinite(hours) || watts < 0 || hours < 0 || hours > 24) {
      errors.push(`Line ${idx + 1} is invalid: "${line}". Use: name, watts, hours per day.`);
      return;
    }
    const kwh = (watts * hours) / 1000;
    dailyKwh += kwh;
    rows.push([parts[0], fmt(watts, 0), fmt(hours, 2), fmt(kwh, 3), money(kwh * 30 * rate, cur), money(kwh * 365 * rate, cur)]);
  });
  if (errors.length) return { error: errors.join(' ') };
  rows.push(['Total', '', '', fmt(dailyKwh, 3), money(dailyKwh * 30 * rate, cur), money(dailyKwh * 365 * rate, cur)]);
  return {
    values: [
      { label: 'Estimated monthly cost', value: money(dailyKwh * 30 * rate, cur), primary: true },
      { label: 'Daily energy use', value: `${fmt(dailyKwh, 3)} kWh` },
      { label: 'Monthly energy use', value: `${fmt(dailyKwh * 30, 2)} kWh` },
      { label: 'Yearly cost', value: money(dailyKwh * 365 * rate, cur) },
    ],
    table: { columns: ['Appliance', 'Watts', 'Hours/day', 'kWh/day', 'Cost/month', 'Cost/year'], rows },
    note: 'Uses 30 days per month and 365 days per year. Actual use varies with the appliance.',
  };
};

export const FINANCE_COMPUTE: Record<string, ComputeFn> = {
  budget,
  'profit-margin': profitMargin,
  discount,
  'income-tax': incomeTax,
  salary,
  'break-even': breakEven,
  'shopping-discount': shoppingDiscount,
  'fuel-cost': fuelCost,
  'trip-expense': tripExpense,
  'bill-split': billSplit,
  electricity,
};
