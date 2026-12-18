/*
 * Default site content. Staff can change all of this from the Staff page
 * (Edit site content tab) without touching code; their changes are saved in
 * the database and take priority over what is written here.
 *
 * The weekly modules themselves are in js/curriculum.js.
 *
 * Links: put a full address (https://...) in `url`. An empty url shows the
 * item as "link coming soon".
 */
(function () {
  var cfg = window.HUB_CONFIG, curriculum = window.HUB_CURRICULUM;
  var start = Date.parse(cfg.programmeStart + 'T00:00:00Z'), DAY = 864e5;
  function iso(t) { return new Date(t).toISOString().slice(0, 10); }

  // Each week's assignment is due 6 days after the week starts.
  var assignments = curriculum.map(function (w, i) {
    return { id: 'a' + (i + 1), week: i + 1, task: w.assignment.task, course: w.assignment.course,
      due: iso(start + (i * 7 + 6) * DAY), details: w.assignment.details };
  });
  var weeks = curriculum.map(function (w) {
    var c = JSON.parse(JSON.stringify(w)); delete c.assignment; return c;
  });

  window.HUB_DEFAULT_CONTENT = {
    announcements: [
      { date: '2026-12-16', text: 'The Fall 2026 cohort ended on 16 December. Thank you all! Every weekly module stays open for review, and next cohort dates will appear here.' },
      { date: '2026-11-01', text: 'Ghana session times are now one hour later (5:00 pm for Tuesday and Wednesday, 4:30 pm for Friday) because the US clocks changed.' },
      { date: '2026-09-09', text: 'Welcome to the Fall 2026 internship. Start with the programme introduction on the About page, then open Week 1 on the Learning page.' }
    ],

    weeks: weeks,
    assignments: assignments,

    // Weekly live sessions. Times in Ghana change when US clocks change.
    schedule: [
      { day: 'Tuesday', course: 'QuickBooks Online', mt: '10:00 am', ghanaBefore: '4:00 pm', ghanaAfter: '5:00 pm', zoom: '' },
      { day: 'Wednesday', course: 'Disciple Soft Skills', mt: '10:00 am', ghanaBefore: '4:00 pm', ghanaAfter: '5:00 pm', zoom: '' },
      { day: 'Friday', course: 'Accounting', mt: '9:30 am', ghanaBefore: '3:30 pm', ghanaAfter: '4:30 pm', zoom: '' }
    ],
    clockChange: '2026-11-01',

    // Milestone tests that staff tick off per intern.
    tests: ['Accounting milestone test', 'QuickBooks milestone test'],

    // Certifications interns track themselves.
    certifications: ['QuickBooks Online Level 1', 'QuickBooks Online Level 2', 'Intuit Bookkeeping'],

    resources: [
      { title: 'Accounting', text: 'Syllabus, Learn Accounting for Free, videos.', links: [{ label: 'Accounting syllabus', url: '' }, { label: 'Learn Accounting for Free', url: '' }] },
      { title: 'QuickBooks Online', text: 'Training videos and practice. Accept your BookSmartsPro invitation (around week 7 or 8) before it expires.', links: [{ label: 'QuickBooks Online test drive company', url: 'https://qbo.intuit.com/redir/testdrive' }, { label: 'BookSmartsPro', url: '' }] },
      { title: 'Disciple Soft Skills', text: 'Syllabus, slides, readings, reflections.', links: [{ label: 'Soft Skills syllabus', url: '' }] },
      { title: 'Meeting recordings', text: 'Organised by date and topic.', links: [{ label: 'Recordings folder', url: '' }] }
    ],

    contacts: [
      { need: 'Lessons, assignments, attendance', contact: 'Your Teaching Assistant', email: '' },
      { need: 'Certification confusion', contact: 'Your Teaching Assistant', email: '' },
      { need: 'Certification or QuickBooks access', contact: 'Designated support person', email: '' },
      { need: 'Programme information', contact: 'Programme Coordinator', email: '' }
    ],

    // Short looping clips on the home page (free stock video from Pexels).
    homeClips: [
      { label: 'Learn', text: 'Weekly lessons and independent study, at your own pace.', alt: 'A young Black woman studying on a laptop in a library',
        src: 'https://videos.pexels.com/video-files/5939918/5939918-sd_960_540_25fps.mp4',
        poster: 'https://images.pexels.com/videos/5939918/pexels-photo-5939918.jpeg?auto=compress&cs=tinysrgb&w=640',
        page: 'https://www.pexels.com/video/woman-using-a-laptop-in-a-library-5939918/' },
      { label: 'Practise', text: 'Hands-on bookkeeping and QuickBooks practice every week.', alt: 'Hands working a calculator beside a notebook',
        src: 'https://videos.pexels.com/video-files/7490517/7490517-sd_960_540_30fps.mp4',
        poster: 'https://images.pexels.com/videos/7490517/pexels-photo-7490517.jpeg?auto=compress&cs=tinysrgb&w=640',
        page: 'https://www.pexels.com/video/person-using-a-calculator-7490517/' },
      { label: 'Grow', text: 'Teamwork, mentoring and soft skills for your career.', alt: 'A team of young Black professionals in a meeting',
        src: 'https://videos.pexels.com/video-files/9365449/9365449-sd_960_540_25fps.mp4',
        poster: 'https://images.pexels.com/videos/9365449/pexels-photo-9365449.jpeg?auto=compress&cs=tinysrgb&w=640',
        page: 'https://www.pexels.com/video/people-having-a-meeting-9365449/' }
    ],

    typingTestUrl: 'https://monkeytype.com/'
  };
})();
