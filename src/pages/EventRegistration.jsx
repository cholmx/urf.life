import React,{useState,useEffect} from 'react';
import {Link} from 'react-router-dom';
import {motion} from 'framer-motion';
import { FiCalendar, FiExternalLink } from 'react-icons/fi';
import SafeIcon from '../common/SafeIcon';
import PageNav from '../common/PageNav';
import { LoadingSpinner } from '../components/LoadingSpinner';
import supabase from '../lib/supabase';
import StandardButton from '../components/StandardButton';
import {sanitizeHtml} from '../utils/sanitizeHtml';
import {plainTextToHtml} from '../lib/textToHtml';
import {formatDate,formatTime,getTodayDateString} from '../utils/dateFormat';
import AddToCalendarButton from '../components/AddToCalendarButton';
import {isArchived} from '../staffComms/lib/helpers';
import {withDisplayDate} from '../staffComms/lib/calendar-grid';
import {isSafeUrl} from '../utils/isSafeUrl';

const EventRegistration=()=> {
  const [events,setEvents]=useState([]);
  const [loading,setLoading]=useState(true);

  useEffect(()=> {
    fetchEvents();
  },[]);

  const fetchEvents=async ()=> {
    try {
      // Events are now managed in the Communication Organizer (Type: Event)
      // rather than a dedicated admin panel - this reads the same unified,
      // published-only table the Organizer and public Calendar use.
      // Sorted client-side below instead of in this query - event_date
      // isn't actually the right sort key for a recurring event (see the
      // withDisplayDate comment just below), so ordering by it here would
      // still put a recurring event in the wrong position even once its
      // displayed date is correct.
      const {data,error}=await supabase
        .from('staff_announcements_portal123')
        .select('*')
        .eq('happening_type','event')
        .eq('is_published',true);

      if (error) throw error;
      // Unlike ClassRegistration's grace window, an event drops off the
      // instant its date passes - there's no "you can still join Sunday
      // after it started" case for a one-time event. isArchived also
      // correctly keeps recurring/multi-date events listed.
      const today=getTodayDateString();
      const withDates=withDisplayDate((data || []).filter(e=> !isArchived(e,today)),today);
      withDates.sort((a,b)=> {
        if (a.displayDate && b.displayDate) return a.displayDate < b.displayDate ? -1 : a.displayDate > b.displayDate ? 1 : 0;
        if (a.displayDate) return -1;
        if (b.displayDate) return 1;
        return 0;
      });
      setEvents(withDates);
    } catch (error) {
      console.error('Error fetching events:',error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-accent py-12 flex items-center justify-center">
        <div className="text-center">
          <LoadingSpinner size="lg" className="justify-center mb-4" />
          <p className="text-text-primary font-inter">Loading...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-accent py-12 relative">
      <PageNav />

      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="text-center mb-12">
          <motion.div
            initial={{opacity: 0,y: 30}}
            animate={{opacity: 1,y: 0}}
            transition={{duration: 0.4}}
            className="flex items-center justify-center space-x-4 mb-1"
          >
            <SafeIcon icon={FiCalendar} className="h-8 w-8 text-primary" />
            <Link to="/" className="hover:text-primary transition-colors">
              <h1 className="text-3xl md:text-4xl font-extrabold">
                Events
              </h1>
            </Link>
          </motion.div>
          <motion.p
            initial={{opacity: 0,y: 30}}
            animate={{opacity: 1,y: 0}}
            transition={{duration: 0.4,delay: 0.1}}
            className="text-base page-subtitle"
          >
            Upcoming church events and activities
          </motion.p>
        </div>

        {/* Events List */}
        {events.length===0 ? (
          <motion.div
            initial={{opacity: 0,y: 20}}
            animate={{opacity: 1,y: 0}}
            className="card-clay rounded-2xl shadow-modern p-16 text-center"
          >
            <div className="w-20 h-20 bg-primary/10 rounded-full flex items-center justify-center mx-auto mb-5">
              <SafeIcon icon={FiCalendar} className="h-9 w-9 text-primary" />
            </div>
            <h2 className="text-xl font-bold text-text-primary mb-2">No Events Available</h2>
            <p className="text-text-light max-w-xs mx-auto">Check back soon — upcoming events with registration will appear here.</p>
          </motion.div>
        ) : (
          <div className={events.length===1 ? "max-w-2xl mx-auto" : "grid grid-cols-1 md:grid-cols-2 gap-8"}>
            {events.map((event,index)=> (
              <motion.div
                key={event.id}
                initial={{opacity: 0,y: 30}}
                animate={{opacity: 1,y: 0}}
                transition={{duration: 0.25,delay: index * 0.05}}
                className="card-clay rounded-lg shadow-md p-6 hover:shadow-lg transition-shadow"
              >
                <h3 className="text-xl font-extrabold text-text-primary mb-2">
                  {event.title}
                </h3>
                {event.displayDate && (
                  <p className="text-sm text-text-light mb-4">
                    {formatDate(event.displayDate, {weekday: 'long',year: 'numeric',month: 'long',day: 'numeric'})}
                    {event.event_time && ` at ${formatTime(event.event_time)}`}
                    {event.event_location && ` · ${event.event_location}`}
                  </p>
                )}
                <div
                  className="text-text-primary mb-6 prose prose-sm max-w-none rendered-content"
                  dangerouslySetInnerHTML={{__html: sanitizeHtml(plainTextToHtml(event.flyer_text))}}
                />
                <div className="flex flex-wrap items-center gap-4">
                  {event.link && isSafeUrl(event.link) && (
                    <StandardButton
                      onClick={() => window.open(event.link, '_blank', 'noopener,noreferrer')}
                      icon={FiExternalLink}
                    >
                      Register Here
                    </StandardButton>
                  )}
                  <AddToCalendarButton
                    title={event.title}
                    description={event.flyer_text}
                    date={event.displayDate}
                    startTime={event.event_time}
                    endTime={event.end_time}
                    location={event.event_location}
                  />
                </div>
              </motion.div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default EventRegistration;