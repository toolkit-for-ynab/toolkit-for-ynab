module.exports = [
  {
    name: 'CategoryGroupPacing',
    type: 'checkbox',
    default: false,
    section: 'budget',
    title: 'Category Group Caps & Daily Pacing',
    description:
      'Show spending against a cap on each category group, with the amount left per day. Green is behind the month, amber is ahead of it, and red is more than 10% ahead or over the cap.',
  },
  {
    name: 'CategoryGroupPacingCap',
    type: 'select',
    default: 'targets',
    section: 'budget',
    title: 'Category Group Cap Source',
    description:
      "Choose how each group's cap is set: the total of its category targets, or its average monthly spending.",
    options: [
      { name: 'Sum of category targets', value: 'targets' },
      { name: 'Average spend, last 3 months', value: 'average-3' },
      { name: 'Average spend, last 6 months', value: 'average-6' },
    ],
  },
  {
    name: 'CategoryGroupPacingReduction',
    type: 'select',
    default: '0.10',
    section: 'budget',
    title: 'Category Group Cap Reduction',
    description:
      'Lower an average-based cap by this percentage. Turn off to use the plain average. Target-based caps are not affected.',
    options: [
      { name: '5% below average', value: '0.05' },
      { name: '10% below average', value: '0.10' },
      { name: '15% below average', value: '0.15' },
      { name: '20% below average', value: '0.20' },
      { name: '25% below average', value: '0.25' },
      { name: '30% below average', value: '0.30' },
    ],
  },
];
