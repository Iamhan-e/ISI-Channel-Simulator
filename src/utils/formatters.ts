export const formatETB = (value: number, decimals: number = 0) => {
  return new Intl.NumberFormat('en-ET', {
    style: 'currency',
    currency: 'ETB',
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
};