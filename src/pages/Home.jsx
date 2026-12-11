import React,{useState,useEffect} from 'react';
import {Link} from 'react-router-dom';
import {motion} from 'framer-motion';
import { FiPlay, FiMic, FiUsers, FiCreditCard, FiUserPlus, FiMail, FiCalendar, FiBookOpen, FiSettings, FiFacebook, FiInstagram, FiYoutube, FiGlobe, FiLogIn, FiExternalLink, FiFileText, FiHeadphones, FiTrendingUp, FiCheck, FiKey } from 'react-icons/fi';
import SafeIcon from '../common/SafeIcon';
import {SkeletonBox,SkeletonGrid} from '../components/LoadingSkeletons';
import supabase from '../lib/supabase';
import {getTodayDateString} from '../utils/dateFormat';
import {CLASS_LISTING_GRACE_DAYS} from '../staffComms/lib/helpers';

const Home=()=> {
  const [hasEvents,setHasEvents]=useState(false);
  const [hasClasses,setHasClasses]=useState(false);
  const [hasResources,setHasResources]=useState(false);
  const [featuredDbButtons,setFeaturedDbButtons]=useState([]);
  const [loading,setLoading]=useState(true);

  useEffect(()=> {
    checkAvailability();
  },[]);

  const checkAvailability=async ()=> {
    try {
      // The Classes button should disappear once every class has passed
      // its listing grace period (see isClassListingActive) - not just
      // when there are literally zero class rows.
      const cutoff=new Date(getTodayDateString() + 'T12:00:00');
      cutoff.setDate(cutoff.getDate() - CLASS_LISTING_GRACE_DAYS);
      const cutoffStr=cutoff.toISOString().slice(0,10);

      const [
        {data: events},
        {data: classes},
        {data: resources},
        {data: featuredButtons}
      ]=await Promise.all([
        supabase.from('staff_announcements_portal123').select('id').eq('happening_type','event').eq('is_published',true).limit(1),
        supabase.from('staff_announcements_portal123').select('id').eq('happening_type','class').eq('is_published',true).or(`event_date.is.null,event_date.gte.${cutoffStr}`).limit(1),
        supabase.from('resources_portal123').select('id').limit(1),
        supabase
          .from('featured_buttons_portal123')
          .select('*')
          .order('display_order',{ascending: true})
      ]);

      setHasEvents(events && events.length > 0);
      setHasClasses(classes && classes.length > 0);
      setHasResources(resources && resources.length > 0);
      setFeaturedDbButtons(featuredButtons || []);
    } catch (error) {
      console.error('Error checking availability:',error);
    } finally {
      setLoading(false);
    }
  };

  // The growth campaign button's title/description/icon/path are still
  // fixed here (its gradient styling and copy are special-cased, not
  // driven by the row's own columns) - this row in featured_buttons_portal123
  // exists purely so it can be toggled on/off from the same admin screen
  // as the other featured buttons. Default to shown if the row hasn't
  // been seeded yet (migration not applied), so the button doesn't
  // disappear in the meantime.
  const growthCampaignRow=featuredDbButtons.find(btn=> btn.button_type==='growth_campaign');
  const showGrowthCampaign=growthCampaignRow ? growthCampaignRow.is_active : true;

  const featuredButtons=[
    ...(showGrowthCampaign ? [{title: 'Transforming Together Growth Campaign',description: 'Updates, vision, and ways to give and commit',icon: FiTrendingUp,path: '/capital-campaign',gradient: true}] : []),
    ...featuredDbButtons
      .filter(btn=> btn.is_active && btn.button_type!=='growth_campaign')
      .map(btn=> ({
        title: btn.title,
        description: btn.description || '',
        icon: FiCheck,
        path: btn.path,
        isInternal: !(btn.path || '').startsWith('http')
      })),
    ...(hasClasses ? [{title: 'Classes',description: 'Available church classes',icon: FiBookOpen,path: '/class-registration',isYellow: true}] : []),
    ...(hasEvents ? [{title: 'Events',description: 'Upcoming church events',icon: FiCalendar,path: '/event-registration',isOrange: true}] : [])
  ];

  const mainButtons=[
    {title: 'The Happenings',description: 'This week’s update',icon: FiMail,path: '/announcements',isInternal: true},
    {title: 'Sermon Blog',description: 'Weekly sermons',icon: FiFileText,path: '/sermon-blog',isInternal: true},
    {title: 'Shine Podcast',description: 'Latest episodes',icon: FiMic,path: '/shine-podcast',isInternal: true},
    // Same "still has at least one active one" gate ClassRegistration's own
    // fetch applies (isClassListingActive) - hasClasses already reflects
    // that, so this button and the page it links to never disagree about
    // whether there's anything to show.
    ...(hasClasses ? [{title: 'Upcoming Classes',description: 'Classes happening soon',icon: FiBookOpen,path: '/class-registration',isInternal: true}] : []),
    {title: 'Sermon Podcast',description: 'Listen to recordings',icon: FiHeadphones,path: '/sermon-podcast',isInternal: true},
    {title: 'Give',description: 'Support our ministry',icon: FiCreditCard,path: 'https://onrealm.org/urfellowship/-/form/give/now',isInternal: false},
    {title: 'Table Group Sign-Up',description: 'Join a small group',icon: FiUsers,path: '/table-group-signup',isInternal: true},
    {title: 'Facility Rental',description: 'Request to use our space',icon: FiKey,path: '/rental',isInternal: true},
    {title: 'Join Realm',description: 'Our online community',icon: FiUserPlus,path: '/join-realm',isInternal: true},
    // Same "still has at least one active one" gate EventRegistration's own
    // fetch applies - hasEvents already reflects that, so this button and
    // the page it links to never disagree about whether there's anything
    // to show.
    ...(hasEvents ? [{title: 'Upcoming Events',description: 'Events happening soon',icon: FiCalendar,path: '/event-registration',isInternal: true}] : [])
  ];

  const quickLinks=[
    {title: 'Contact',icon: FiMail,path: '/contact',isInternal: true},
    {title: 'Calendar',icon: FiCalendar,path: '/calendar',isInternal: true},
    ...(hasResources ? [{title: 'Resources',icon: FiBookOpen,path: '/resources',isInternal: true}] : []),
    {title: 'Realm',icon: FiLogIn,path: 'https://onrealm.org/urfellowship/'},
    {title: 'Website',icon: FiGlobe,path: 'https://urfellowship.com'}
  ];

  const socialLinks=[
    {name: 'Facebook',icon: FiFacebook,url: 'https://www.facebook.com/urfellowship/'},
    {name: 'Instagram',icon: FiInstagram,url: 'https://www.instagram.com/urfellowship/'},
    {name: 'YouTube',icon: FiYoutube,url: 'https://www.youtube.com/c/TheUpperRoomFellowship'}
  ];

  return (
    <div className="min-h-screen py-6 md:py-10 bg-accent">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <header className="text-center mb-4 md:mb-6">
          <motion.h1
            initial={{opacity: 0,y: 20}} animate={{opacity: 1,y: 0}} transition={{duration: 0.35}}
            className="font-gsans font-bold text-xl md:text-3xl text-text-primary tracking-tight flex items-center justify-center gap-2.5"
          >
            <img src="/logonegtransblack%20copy.png" alt="" className="h-[1.35em] w-auto" />
            <span>Upper Room Fellowship</span>
          </motion.h1>
        </header>

        <main>
          {loading ? (
            <div className="flex flex-col items-center gap-8">
              <div className="w-full max-w-[344px] md:max-w-[711px]">
                <div className="bg-primary/10 rounded-2xl animate-pulse w-full h-[100px] mb-4"></div>
              </div>
              <div className="flex flex-col gap-4 w-full max-w-[344px] md:max-w-[711px]">
                <div className="bg-primary/10 rounded-2xl animate-pulse w-full h-[70px]"></div>
                <div className="bg-primary/10 rounded-2xl animate-pulse w-full h-[70px]"></div>
              </div>
              <div className="w-full max-w-[344px] md:max-w-[711px]">
                <SkeletonGrid
                  items={9}
                  columns={3}
                  itemClassName="bg-primary/10 rounded-2xl min-h-[160px] md:min-h-[200px] p-5 flex flex-col items-center justify-center space-y-3"
                  itemStyle={{}}
                />
              </div>
              <div className="flex justify-center gap-3 mt-8">
                {Array(3).fill(0).map((_, i) => (
                  <SkeletonBox key={i} width="w-[130px] md:w-[150px]" height="h-12" rounded="rounded-xl" className="bg-primary/10" />
                ))}
              </div>
            </div>
          ) : (
            <>
              {featuredButtons.length > 0 && (
                <section className="mb-8 flex justify-center w-full">
                  <div className="flex flex-col gap-3 md:gap-4 w-full max-w-[344px] md:max-w-[711px]">
                    {featuredButtons.map((button, i) => (
                      <HomeButton key={button.title} {...button} isFeatured delay={0.15 + i * 0.05} />
                    ))}
                  </div>
                </section>
              )}

              <section className="flex justify-center w-full">
                <div className="w-full max-w-[344px] md:max-w-[711px]">
                  <div className="hidden md:grid md:grid-cols-3 gap-4 w-full items-stretch">
                    {mainButtons.map((button, i) => (
                      <HomeButton key={button.title} {...button} delay={0.25 + i * 0.025} stretch />
                    ))}
                  </div>
                  <div className="grid grid-cols-2 md:hidden gap-3 w-full items-stretch">
                    {mainButtons.map((button, i) => (
                      <HomeButton key={button.title} {...button} delay={0.25 + i * 0.025} isLastOdd={mainButtons.length % 2 !== 0 && i === mainButtons.length - 1} stretch />
                    ))}
                  </div>
                </div>
              </section>

              <section className="mt-14 flex flex-col items-center">
                <motion.div
                  initial={{opacity: 0, y: 16}}
                  animate={{opacity: 1, y: 0}}
                  transition={{duration: 0.25, delay: 0.45}}
                  className="flex items-center gap-3 mb-5"
                >
                  <div className="h-px w-10 bg-text-light/30"></div>
                  <span className="font-caladea italic text-xs uppercase tracking-widest text-text-light">Quick Links</span>
                  <div className="h-px w-10 bg-text-light/30"></div>
                </motion.div>
                <div className="flex flex-wrap justify-center gap-3 w-full max-w-[344px] md:max-w-[711px]">
                  {quickLinks.map((link, i) => (
                    <QuickLinkButton key={link.title} {...link} delay={0.5 + i * 0.05} />
                  ))}
                </div>
              </section>
            </>
          )}

          <motion.footer
            initial={{opacity: 0}} animate={{opacity: 1}} transition={{duration: 0.4, delay: 0.6}}
            className="mt-16 text-center"
          >
            <div className="flex items-center justify-center gap-3 mb-5">
              <div className="h-px w-10 bg-text-light/30"></div>
              <span className="font-caladea italic text-xs uppercase tracking-widest text-text-light">Follow Us</span>
              <div className="h-px w-10 bg-text-light/30"></div>
            </div>
            <div className="flex justify-center space-x-3">
              {socialLinks.map((social, i) => (
                <motion.a
                  key={social.name} href={social.url} target="_blank" rel="noopener noreferrer"
                  initial={{opacity: 0, scale: 0.8}} animate={{opacity: 1, scale: 1}} transition={{duration: 0.25, delay: 0.65 + i * 0.1}}
                  className="p-3 rounded-full bg-[#264647] hover:bg-[#172B2C] text-white transition-all duration-300 hover:scale-110"
                >
                  <SafeIcon icon={social.icon} className="h-5 w-5" />
                </motion.a>
              ))}
            </div>
            <div className="mt-12">
              <Link to="/admin" className="inline-flex items-center space-x-1 text-text-light/40 hover:text-text-light transition-colors text-xs">
                <SafeIcon icon={FiSettings} className="h-3 w-3" />
                <span>Admin</span>
              </Link>
            </div>
          </motion.footer>
        </main>
      </div>
    </div>
  );
};

const HomeButton = ({ title, description, icon, path, isFeatured = false, isInternal = true, delay = 0, gradient = false, isYellow = false, isOrange = false, isLastOdd = false, stretch = false }) => {
  const baseClasses = isFeatured
    ? "relative overflow-hidden p-4 md:p-5 rounded-2xl clay-shadow transition-all duration-300 hover:-translate-y-1 active:scale-[0.97] block group w-full hover:shadow-[0_0_20px_rgba(249,171,85,0.5)]"
    : `relative overflow-hidden p-5 rounded-2xl clay-shadow transition-all duration-300 hover:-translate-y-1 active:scale-[0.97] block text-center group flex flex-col justify-center items-center w-full hover:shadow-[0_0_20px_rgba(249,171,85,0.5)]${stretch ? ' h-full' : ' min-h-[160px] md:min-h-[200px]'}`;

  const featuredClasses = gradient ? "" : "text-white";
  const mainClasses = "bg-gradient-to-b from-[#253839] to-[#172B2C] hover:from-[#65927D] hover:to-[#5B8B75] text-white";

  const iconColor = (isYellow || isOrange) ? 'text-text-primary' : 'text-white';
  const textColor = (isYellow || isOrange) ? 'text-text-primary' : 'text-white';
  const subTextColor = (isYellow || isOrange) ? 'text-text-primary/70' : 'text-white/75';
  const iconBgClass = (isYellow || isOrange) ? 'bg-black/10' : 'bg-white/15';

  const content = (
    <>
      <div className="absolute inset-0 bg-gradient-to-br from-white/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300"></div>
      {isFeatured ? (
        <div className="relative z-10 flex items-center justify-between">
          <div className="flex items-center space-x-3 md:space-x-4 flex-1">
            <div className={`${iconBgClass} p-2.5 md:p-3 rounded-xl flex-shrink-0`}>
              <SafeIcon icon={icon} className={`h-5 w-5 md:h-6 md:w-6 ${iconColor}`} />
            </div>
            <div className="text-left flex-1 min-w-0">
              <h3 className={`text-sm md:text-base font-bold font-gsans leading-tight ${textColor}`}>{title}</h3>
              <p className={`font-sans italic text-xs leading-tight mt-0.5 ${subTextColor}`}>{description}</p>
            </div>
          </div>
          <div className={`flex items-center space-x-1 flex-shrink-0 ml-2 opacity-60 group-hover:opacity-100 transition-opacity duration-200 ${textColor}`}>
            <SafeIcon icon={FiExternalLink} className="h-4 w-4" />
          </div>
        </div>
      ) : (
        <div className="relative z-10 flex flex-col items-center">
          <div className="p-2.5 rounded-xl bg-[#264647] mb-2.5 md:mb-3 transition-all duration-300 group-hover:scale-110 group-hover:bg-[#5f8e78]">
            <SafeIcon icon={icon} className="h-5 w-5 md:h-6 md:w-6 text-white" />
          </div>
          <h3 className="text-sm md:text-base font-bold font-gsans leading-tight text-white">{title}</h3>
          <p className="font-sans italic text-xs leading-tight text-white/70 mt-0.5">{description}</p>
        </div>
      )}
    </>
  );

  // Every featured-button color gets the same soft treatment: a lighter
  // tint of its own color fading into the true color top-to-bottom,
  // rather than a flat fill - vertical (not diagonal) specifically so
  // the transition stays confined to the button's short dimension; on
  // a wide, short bar like these, a diagonal sweep stretches the same
  // color difference across the full width and reads as a much
  // stronger gradient than intended. gradient:true (the Growth
  // Campaign button) anchors on the brand's lighter teal (jungle teal,
  // #5B8B75) instead of the dark-teal-to-near-black pairing it used
  // before, which read as barely a gradient at all.
  const gradientStyle = gradient
    ? {background: 'linear-gradient(180deg, #65927D 0%, #5B8B75 100%)'}
    : isOrange
      ? {background: 'linear-gradient(180deg, #F9B05F 0%, #F9AB55 100%)'}
      : isYellow
        ? {background: 'linear-gradient(180deg, #EE8663 0%, #C65E3B 100%)'}
        : isFeatured
          ? {background: 'linear-gradient(180deg, #C96747 0%, #C65D3B 100%)'}
          : {};

  return (
    <motion.div initial={{opacity: 0, y: 30}} animate={{opacity: 1, y: 0}} transition={{duration: 0.3, delay}} className={`${isLastOdd ? 'col-span-2' : ''}${stretch ? ' h-full flex flex-col' : ''}`}>
      {isInternal ? (
        <Link to={path} className={`${baseClasses} ${isFeatured ? featuredClasses : mainClasses}`} style={gradientStyle}>
          {content}
        </Link>
      ) : (
        <a href={path} target="_blank" rel="noopener noreferrer" className={`${baseClasses} ${isFeatured ? featuredClasses : mainClasses}`} style={gradientStyle}>
          {content}
        </a>
      )}
    </motion.div>
  );
};

const QuickLinkButton = ({ title, icon, path, isInternal = false, delay = 0 }) => {
  const className = "relative overflow-hidden px-4 py-3 rounded-xl card-clay border border-black/8 hover:border-primary/30 transition-all duration-300 hover:-translate-y-1 active:scale-95 group flex items-center gap-2.5 w-[130px] md:w-[150px] justify-center";
  const inner = (
    <>
      <SafeIcon icon={icon} className="h-4 w-4 text-primary transition-transform duration-300 group-hover:scale-110 flex-shrink-0" />
      <span className="text-[11px] md:text-xs font-extrabold font-gsans text-text-primary group-hover:text-primary transition-colors duration-200">{title}</span>
    </>
  );
  return (
    <motion.div initial={{opacity: 0, y: 20}} animate={{opacity: 1, y: 0}} transition={{duration: 0.25, delay}}>
      {isInternal ? (
        <Link to={path} className={className}>{inner}</Link>
      ) : (
        <a href={path} target="_blank" rel="noopener noreferrer" className={className}>{inner}</a>
      )}
    </motion.div>
  );
};

export default Home;
