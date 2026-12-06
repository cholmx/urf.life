import supabase from './supabase';

// Formspree could only post to its own fixed recipient from the browser
// with no secret required; now that facility rentals already needed a
// Resend-backed edge function (see send-rental-email), these three form
// types route through send-form-email instead so every outgoing
// notification goes through the same provider.
export const sendEmail = async (formData, formType) => {
  try {
    const { error } = await supabase.functions.invoke('send-form-email', {
      body: { formType, ...formData },
    });
    if (error) throw error;
    return { success: true, error: null };
  } catch (error) {
    console.error('Error sending email:', error);
    return { success: false, error: error.message };
  }
};
