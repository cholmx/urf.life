import React, { useState, useEffect, useCallback, useRef } from 'react';
import SignupSheetBuilder from './SignupSheetBuilder';
import SignupSheetPreview from './SignupSheetPreview';
import supabase from '../../lib/supabase';
import './signupSheet.css';

const defaultColumns = () => {
  const names = ['Name', 'Email', 'Phone'];
  const w = Math.floor(100 / names.length);
  const rem = 100 - w * names.length;
  return names.map((name, i) => ({ name, width: w + (i === 0 ? rem : 0) }));
};

const defaultSheetData = () => ({
  title: '',
  showDateTime: true,
  dateTimeLabel: 'Date & Time:',
  instructions: '',
  columns: defaultColumns(),
  rows: 20,
  accentColor: '#0D2B23',
});

// Ported from Sign-Up-Sheet-App-Design-6580. The standalone app used
// react-router routes (/ and /preview) to switch views; here it's local
// state instead, since this is mounted as one tab inside /admin rather
// than owning its own URL.
//
// `happening`, when set, is a { id, title, event_date } handed over by the
// Communication Organizer's "Sign-up" section. It's used to load/save this
// sheet's config onto that happening's `signup_sheet_config` column instead
// of just living in local state.
export default function SignupSheetMaker({ happening, onClearHappening }) {
  const [view, setView] = useState('builder');
  const [sheetData, setSheetData] = useState(defaultSheetData);
  const [saveState, setSaveState] = useState('idle');
  const [loadedForId, setLoadedForId] = useState(null);
  // A load failure (network blip, timeout) used to be treated identically
  // to "no sheet exists yet" - falling back to blank defaults and marking
  // itself loaded, so clicking "Save to Happening" would silently
  // overwrite a previously-saved sheet with those blanks. Now a failure
  // blocks the builder entirely until a retry actually succeeds.
  const [loadError, setLoadError] = useState(null);
  const [retryCount, setRetryCount] = useState(0);
  const sheetDataRef = useRef(sheetData);
  useEffect(() => { sheetDataRef.current = sheetData; }, [sheetData]);

  useEffect(() => {
    if (!happening || loadedForId === happening.id) return;
    let cancelled = false;
    (async () => {
      const { data, error } = await supabase
        .from('staff_announcements_portal123')
        .select('signup_sheet_config')
        .eq('id', happening.id)
        .single();
      if (cancelled) return;
      if (error) {
        setLoadError(error);
        return;
      }
      const existing = data?.signup_sheet_config;
      if (existing) {
        setSheetData(existing);
      } else {
        setSheetData({
          ...defaultSheetData(),
          title: happening.title || '',
          dateTimeLabel: happening.event_date
            ? new Date(happening.event_date + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })
            : 'Date & Time:',
        });
      }
      setLoadError(null);
      setLoadedForId(happening.id);
      setSaveState('idle');
    })();
    return () => { cancelled = true; };
  }, [happening, loadedForId, retryCount]);

  // Wraps the raw setter so any edit after a save clears the "Saved"/
  // "error" button state back to idle - otherwise the button kept
  // reading "Saved" even after further unsaved edits, masking that
  // there was anything new to save.
  const updateSheetData = useCallback((updater) => {
    setSheetData(updater);
    setSaveState(s => (s === 'idle' ? s : 'idle'));
  }, []);

  const handleSaveToHappening = async () => {
    if (!happening) return;
    setSaveState('saving');
    const snapshot = sheetData;
    const { error } = await supabase
      .from('staff_announcements_portal123')
      .update({ signup_sheet_config: snapshot })
      .eq('id', happening.id);
    if (error) {
      setSaveState('error');
      return;
    }
    // If the sheet was edited again while this save was in flight,
    // updateSheetData already reset saveState to 'idle' for that edit -
    // only the edit's own future save can truthfully claim "Saved", so
    // don't overwrite that back to "saved" for a snapshot that's now stale.
    if (sheetDataRef.current === snapshot) {
      setSaveState('saved');
    }
  };

  if (happening && loadError) {
    return (
      <div className="signup-sheet-tool">
        <div className="rounded-lg border border-red-300 bg-red-50 p-6 text-center">
          <p className="text-red-700 font-medium mb-3">
            Couldn't load this happening's saved sign-up sheet. Saving now would overwrite it with a blank one, so saving is blocked until this loads correctly.
          </p>
          <button
            type="button"
            onClick={() => setRetryCount((c) => c + 1)}
            className="px-4 py-2 rounded-md bg-red-600 text-white text-sm font-medium hover:bg-red-700"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="signup-sheet-tool">
      {view === 'builder' ? (
        <SignupSheetBuilder
          sheetData={sheetData}
          setSheetData={updateSheetData}
          onPreview={() => setView('preview')}
          happening={happening}
          saveState={saveState}
          onSaveToHappening={handleSaveToHappening}
          onClearHappening={onClearHappening}
        />
      ) : (
        <SignupSheetPreview
          sheetData={sheetData}
          setSheetData={updateSheetData}
          onBack={() => setView('builder')}
          happening={happening}
          saveState={saveState}
          onSaveToHappening={handleSaveToHappening}
          onClearHappening={onClearHappening}
        />
      )}
    </div>
  );
}
