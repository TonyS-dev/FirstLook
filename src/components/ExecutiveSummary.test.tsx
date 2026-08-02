// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ExecutiveSummary } from './ExecutiveSummary';

describe('ExecutiveSummary', () => {
  it('renders the one-line verdict', () => {
    render(
      <ExecutiveSummary
        verdict="Your data is usable, but there are 3 things to clarify."
        severity="warning"
        consultantTakeaway={null}
      />,
    );

    expect(
      screen.getByText('Your data is usable, but there are 3 things to clarify.'),
    ).toBeInTheDocument();
  });

  it('renders the severity as a visible label, not color alone', () => {
    render(<ExecutiveSummary verdict="Everything checks out." severity="ok" consultantTakeaway={null} />);

    expect(screen.getByText('Looks good')).toBeInTheDocument();
  });

  it('renders the consultant takeaway when present', () => {
    render(
      <ExecutiveSummary
        verdict="Your data is usable, but there are 3 things to clarify."
        severity="critical"
        consultantTakeaway="These findings together suggest the export came from more than one system. Start with the identity conflicts, they affect any LTV analysis."
      />,
    );

    expect(
      screen.getByText(
        'These findings together suggest the export came from more than one system. Start with the identity conflicts, they affect any LTV analysis.',
      ),
    ).toBeInTheDocument();
  });

  it('does not render a takeaway section when null', () => {
    render(<ExecutiveSummary verdict="Everything checks out." severity="ok" consultantTakeaway={null} />);

    expect(screen.queryByText(/start with/i)).not.toBeInTheDocument();
  });
});
