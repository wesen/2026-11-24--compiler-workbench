// Open the built star project in the browser, select Plan, then evaluate this function in the page.
export function planPanel() {
  const panel = [...document.querySelectorAll('section')].find(
    section => section.querySelector('h2')?.textContent === 'Certificate',
  );
  const scrollport = panel.querySelector('table').parentElement;
  const counts = scrollport.querySelector('details');
  if (counts) counts.open = true;
  scrollport.scrollLeft = scrollport.scrollWidth;
  return {
    viewport: innerWidth,
    panel: panel.clientWidth,
    panelContent: panel.scrollWidth,
    tableViewport: scrollport.clientWidth,
    tableContent: scrollport.scrollWidth,
    horizontalScroll: scrollport.scrollLeft,
    overflowX: getComputedStyle(scrollport).overflowX,
    claimWrap: getComputedStyle(counts ?? panel).overflowWrap,
    claims: [...panel.querySelectorAll('summary')]
      .map(summary => summary.textContent)
      .filter(text => text.includes('faster than')),
    estimates: [...document.querySelectorAll('th')]
      .filter(cell => cell.textContent === 'Estimate')
      .map(
        cell =>
          cell.closest('table').querySelector('tbody tr:has(button[data-plan-node*="/"]) td:nth-child(2)')
            ?.textContent,
      ),
  };
}
