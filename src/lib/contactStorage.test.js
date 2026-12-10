import { describe, it, expect, vi, beforeEach } from 'vitest';

// contactStorage talks to the real Supabase client and emailService, both
// of which throw or make network calls at import time - mocked out so this
// stays a pure unit test of the write-then-email-best-effort logic itself.
const fromMock = vi.fn();
const invokeMock = vi.fn();
vi.mock('./supabase', () => ({
  default: {
    from: (...args) => fromMock(...args),
    functions: { invoke: (...args) => invokeMock(...args) },
  },
}));

const sendEmailMock = vi.fn();
vi.mock('./emailService', () => ({
  sendEmail: (...args) => sendEmailMock(...args),
}));

const mergePricingMock = vi.fn((p) => ({ merged: true, input: p }));
vi.mock('./rentalPricing', () => ({
  mergePricing: (...args) => mergePricingMock(...args),
}));

// vi.mock calls above are hoisted above this import by vitest, so these
// still get the mocked ./supabase, ./emailService and ./rentalPricing.
import {
  submitContactForm,
  submitRealmSignup,
  submitFacilityRentalRequest,
  submitTableGroupSignup,
  fetchRentalPricing,
} from './contactStorage';

function insertTable(result) {
  return { insert: vi.fn().mockResolvedValue(result) };
}

beforeEach(() => {
  fromMock.mockReset();
  invokeMock.mockReset();
  sendEmailMock.mockReset();
  mergePricingMock.mockClear();
  sendEmailMock.mockResolvedValue({ success: true, error: null });
  invokeMock.mockResolvedValue({ data: null, error: null });
});

describe('submitContactForm', () => {
  const formData = { name: 'Jo', email: 'jo@example.com', phone: '555-1234', subject: 'Hi', message: 'Hello there' };

  it('inserts the message and fires the contact notification email', async () => {
    fromMock.mockReturnValue(insertTable({ error: null }));

    const result = await submitContactForm(formData);

    expect(result).toEqual({ data: null, error: null });
    expect(fromMock).toHaveBeenCalledWith('contact_messages_portal123');
    expect(sendEmailMock).toHaveBeenCalledWith(formData, 'contact');
  });

  it('returns a friendly error and never emails when the insert fails', async () => {
    fromMock.mockReturnValue(insertTable({ error: { message: 'db exploded' } }));

    const result = await submitContactForm(formData);

    expect(result.data).toBeNull();
    expect(result.error).toBe('We could not send your message. Please try again.');
    expect(sendEmailMock).not.toHaveBeenCalled();
  });

  it('still reports success when the insert succeeds but the email fails', async () => {
    fromMock.mockReturnValue(insertTable({ error: null }));
    sendEmailMock.mockRejectedValue(new Error('resend is down'));

    const result = await submitContactForm(formData);

    expect(result).toEqual({ data: null, error: null });
  });
});

describe('submitRealmSignup', () => {
  it('inserts into realm_signups and fires the realm notification email', async () => {
    const formData = { first_name: 'Jo', last_name: 'Doe', email: 'jo@example.com' };
    fromMock.mockReturnValue(insertTable({ error: null }));

    const result = await submitRealmSignup(formData);

    expect(result).toEqual({ data: null, error: null });
    expect(fromMock).toHaveBeenCalledWith('realm_signups_portal123');
    expect(sendEmailMock).toHaveBeenCalledWith(formData, 'realm');
  });
});

describe('submitTableGroupSignup', () => {
  it('inserts into table_group_signups and fires the table_group notification email', async () => {
    const formData = { first_name: 'Jo', last_name: 'Doe', email: 'jo@example.com', party_size: 2 };
    fromMock.mockReturnValue(insertTable({ error: null }));

    const result = await submitTableGroupSignup(formData);

    expect(result).toEqual({ data: null, error: null });
    expect(fromMock).toHaveBeenCalledWith('table_group_signups_portal123');
    expect(sendEmailMock).toHaveBeenCalledWith(formData, 'table_group');
  });
});

describe('submitFacilityRentalRequest', () => {
  const formData = {
    event_type: 'personal', event_name: 'Birthday Party', responsible_email: 'renter@example.com',
    responsible_first_name: 'Renter', responsible_last_name: 'Person',
  };

  it('inserts the request with a generated id and invokes send-rental-email with just that id', async () => {
    const insert = vi.fn().mockResolvedValue({ error: null });
    fromMock.mockReturnValue({ insert });

    const result = await submitFacilityRentalRequest(formData);

    expect(result).toEqual({ data: null, error: null });
    expect(fromMock).toHaveBeenCalledWith('facility_rental_requests_portal123');

    // send-rental-email re-fetches the canonical row itself rather than
    // trusting posted content (see its own comment) - the only thing the
    // client passes is the id it generated for the insert.
    const insertedRow = insert.mock.calls[0][0][0];
    expect(insertedRow.id).toEqual(expect.any(String));
    expect(invokeMock).toHaveBeenCalledWith('send-rental-email', { body: { id: insertedRow.id } });
    expect(sendEmailMock).not.toHaveBeenCalled();
  });

  it('returns a friendly error and never invokes the email function when the insert fails', async () => {
    fromMock.mockReturnValue(insertTable({ error: { message: 'db exploded' } }));

    const result = await submitFacilityRentalRequest(formData);

    expect(result.data).toBeNull();
    expect(result.error).toBe('We could not submit your rental request. Please try again.');
    expect(invokeMock).not.toHaveBeenCalled();
  });
});

describe('fetchRentalPricing', () => {
  it('merges the stored pricing row on success', async () => {
    const maybeSingle = vi.fn().mockResolvedValue({ data: { pricing: { baseFeeMember: 50 } }, error: null });
    const limit = vi.fn(() => ({ maybeSingle }));
    const select = vi.fn(() => ({ limit }));
    fromMock.mockReturnValue({ select });

    const result = await fetchRentalPricing();

    expect(fromMock).toHaveBeenCalledWith('facility_rental_settings_portal123');
    expect(mergePricingMock).toHaveBeenCalledWith({ baseFeeMember: 50 });
    expect(result).toEqual({ merged: true, input: { baseFeeMember: 50 } });
  });

  it('falls back to mergePricing(null) when the fetch errors', async () => {
    const maybeSingle = vi.fn().mockRejectedValue(new Error('network down'));
    const limit = vi.fn(() => ({ maybeSingle }));
    const select = vi.fn(() => ({ limit }));
    fromMock.mockReturnValue({ select });

    const result = await fetchRentalPricing();

    expect(mergePricingMock).toHaveBeenCalledWith(null);
    expect(result).toEqual({ merged: true, input: null });
  });
});
