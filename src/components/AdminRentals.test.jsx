// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, cleanup } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import userEvent from '@testing-library/user-event';

// AdminRentals talks to the real Supabase client (throws without env vars)
// and the full fetch/insert/update/delete plumbing in useSupabaseCrud - both
// mocked out so this stays a test of AdminRentals' own rendering and
// button-wiring, not a re-test of either of those.
const invokeMock = vi.fn();
const settingsMaybeSingle = vi.fn();
vi.mock('../lib/supabase', () => ({
  default: {
    from: vi.fn((table) => {
      if (table === 'facility_rental_settings_portal123') {
        return { select: () => ({ limit: () => ({ maybeSingle: settingsMaybeSingle }) }) };
      }
      throw new Error(`Unexpected table in test: ${table}`);
    }),
    functions: { invoke: (...args) => invokeMock(...args) },
  },
}));

const updateItemMock = vi.fn();
const deleteItemMock = vi.fn();
let mockItems = [];
vi.mock('../hooks/useSupabaseCrud', () => ({
  useSupabaseCrud: () => ({
    items: mockItems,
    loading: false,
    updateItem: updateItemMock,
    deleteItem: deleteItemMock,
  }),
}));

import AdminRentals from './AdminRentals';
import { ToastProvider } from '../hooks/useToast';
import { ConfirmProvider } from '../hooks/useConfirm';

function renderAdminRentals() {
  return render(
    <ToastProvider>
      <ConfirmProvider>
        <AdminRentals />
      </ConfirmProvider>
    </ToastProvider>
  );
}

function makeRental(overrides = {}) {
  return {
    id: 'r1',
    event_type: 'personal',
    organization_name: '',
    event_name: 'Birthday Party',
    purpose: 'A birthday celebration',
    guest_count: 20,
    event_date: '2030-06-15',
    event_start_time: '14:00',
    event_end_time: '17:00',
    setup_schedule: 'day_of',
    setup_arrival_time: '13:00',
    setup_departure_time: '13:30',
    is_member: true,
    rooms_requested: ['Fellowship Hall'],
    additional_services: [],
    calculated_total: 150,
    price_breakdown: null,
    responsible_first_name: 'Jamie',
    responsible_last_name: 'Smith',
    responsible_email: 'jamie@example.com',
    responsible_phone: '555-0100',
    return_address: '123 Main St',
    signature_name: 'Jamie Smith',
    signature_date: '2030-05-01',
    archived: false,
    notes: '',
    created_at: '2030-05-01T00:00:00Z',
    ...overrides,
  };
}

beforeEach(() => {
  invokeMock.mockReset();
  updateItemMock.mockReset();
  deleteItemMock.mockReset();
  settingsMaybeSingle.mockReset();
  invokeMock.mockResolvedValue({ data: { success: true }, error: null });
  updateItemMock.mockResolvedValue();
  deleteItemMock.mockResolvedValue();
  settingsMaybeSingle.mockResolvedValue({ data: null, error: null });
  mockItems = [makeRental()];
});

afterEach(cleanup);

describe('AdminRentals', () => {
  it('renders an upcoming rental request and its total', async () => {
    renderAdminRentals();

    expect(await screen.findByText('Birthday Party')).toBeInTheDocument();
    expect(screen.getByText('Upcoming (1)')).toBeInTheDocument();
    expect(screen.getByText('Past (0)')).toBeInTheDocument();
    expect(screen.getByText('$150.00')).toBeInTheDocument();
  });

  it('separates past rentals into the Past tab', async () => {
    mockItems = [makeRental({ id: 'r2', event_name: 'Old Event', event_date: '2020-01-01' })];
    renderAdminRentals();

    await screen.findByText('Upcoming (0)');
    expect(screen.getByText('Past (1)')).toBeInTheDocument();
    expect(screen.queryByText('Old Event')).not.toBeInTheDocument();

    await userEvent.click(screen.getByText('Past (1)'));
    expect(await screen.findByText('Old Event')).toBeInTheDocument();
  });

  it('expands a card to show the responsible person email and phone', async () => {
    renderAdminRentals();

    await userEvent.click(await screen.findByText('Birthday Party'));

    expect(screen.getByText('jamie@example.com')).toBeInTheDocument();
    expect(screen.getByText('555-0100')).toBeInTheDocument();
  });

  it('resends the rental email via the edge function and shows a success toast', async () => {
    renderAdminRentals();

    await userEvent.click(await screen.findByText('Birthday Party'));
    await userEvent.click(screen.getByTitle('Resend confirmation & notification emails'));

    await waitFor(() => {
      expect(invokeMock).toHaveBeenCalledWith('send-rental-email', { body: { id: mockItems[0].id } });
    });
    expect(await screen.findByText('Email resent.')).toBeInTheDocument();
  });

  it('shows an error toast when resending fails', async () => {
    invokeMock.mockResolvedValue({ data: null, error: { message: 'Resend API down' } });
    renderAdminRentals();

    await userEvent.click(await screen.findByText('Birthday Party'));
    await userEvent.click(screen.getByTitle('Resend confirmation & notification emails'));

    expect(await screen.findByText('Failed to resend email: Resend API down')).toBeInTheDocument();
  });

  it('does not delete when the confirm dialog is cancelled', async () => {
    renderAdminRentals();

    await userEvent.click(await screen.findByText('Birthday Party'));
    await userEvent.click(screen.getByTitle('Delete'));

    await screen.findByText('Delete this rental request permanently? This cannot be undone.');
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(deleteItemMock).not.toHaveBeenCalled();
  });

  it('deletes the rental once the confirm dialog is accepted', async () => {
    renderAdminRentals();

    await userEvent.click(await screen.findByText('Birthday Party'));
    await userEvent.click(screen.getByTitle('Delete'));

    await screen.findByText('Delete this rental request permanently? This cannot be undone.');
    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }));

    await waitFor(() => expect(deleteItemMock).toHaveBeenCalledWith('r1'));
  });
});
