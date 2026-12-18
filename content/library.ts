// Courses in the Semester 6 library: every theory course with a module syllabus in the PICT
// UG TY B.Tech E&TC syllabus, AY 2026-27. Core courses reuse content/subjects.ts; the Program
// Elective II courses (pages 57 to 79) are below. Module text is the syllabus wording, with
// spacing and obvious repeats tidied. Books are the syllabus text books and reference books.
// Not listed: Mini-project and Seminar (no modules), MDM-4 (chosen from the Annexure-I baskets)
// and Open Elective IV (an NPTEL or SWAYAM course). Pure data: the proxy imports this.
import { subjects } from "./subjects";

export type LibraryCourse = {
  slug: string;
  /** Full course name, as in the syllabus. */
  name: string;
  shortName: string;
  code: string;
  group: "core" | "elective";
  modules: { number: 1 | 2 | 3 | 4; title: string; topics: string }[];
  textbooks: string[];
  courses: { label: string; href: string }[];
};

const core: LibraryCourse[] = subjects
  .map((s) => ({
    slug: s.slug,
    name: s.theory.name,
    shortName: s.shortName,
    code: s.theory.code,
    group: "core" as const,
    modules: s.modules,
    textbooks: s.textbooks,
    courses: s.courses,
  }))
  .sort((a, b) => a.code.localeCompare(b.code));

/** Program Elective II: each student takes one of these, with its lab. */
const electives: LibraryCourse[] = [
  {
    slug: "nsc",
    name: "Network Security and Cryptography",
    shortName: "NSC",
    code: "2626PE11",
    group: "elective",
    modules: [
      {
        number: 1,
        title: "Foundations of network security and cryptography",
        topics:
          "Basic security concepts: confidentiality, integrity, availability (CIA model), security attacks, services, mechanisms, OSI security architecture, steganography, substitution and transposition techniques.",
      },
      {
        number: 2,
        title: "Symmetric and asymmetric cryptography",
        topics: "Symmetric block ciphers (DES, AES, modes of operation), stream ciphers (RC4), public key cryptography (RSA, Diffie-Hellman, ECC), key management and distribution.",
      },
      {
        number: 3,
        title: "Authentication and network security protocols",
        topics:
          "Hash functions (MD5, SHA), message authentication codes (MACs), digital signatures (DSS, ElGamal), PKI, X.509, Kerberos, protocols: SSL/TLS, HTTPS, SSH, IPSec, S/MIME.",
      },
      {
        number: 4,
        title: "Security practices, attacks and countermeasures",
        topics: "Types of attacks: DDoS, buffer overflow, malware (viruses, worms, Trojans), web security, wireless security, firewalls, security policies, real-world case studies.",
      },
    ],
    textbooks: [
      'William Stallings, "Cryptography and Network Security: Principles and Practice", Pearson, 8th edition, 2024',
      'Atul Kahate, "Cryptography and Network Security", McGraw Hill, 5th edition, 2024',
      'Alfred J. Menezes, Paul C. van Oorschot and Scott A. Vanstone, "Handbook of Applied Cryptography", CRC Press, 1st edition, 1996',
      'Behrouz A. Forouzan and Debdeep Mukhopadhyay, "Cryptography and Network Security", McGraw Hill, 3rd edition, 2015',
      'Johannes A. Buchmann, "Introduction to Cryptography", Springer, 2nd edition, 2004',
      'Christof Paar and Jan Pelzl, "Understanding Cryptography: A Textbook for Students and Practitioners", Springer, 2nd edition, 2010',
    ],
    courses: [
      { label: "NPTEL: Cryptography and Network Security, Prof. Sourav Mukhopadhyay, IIT Kharagpur", href: "https://nptel.ac.in/courses/106105162" },
      { label: "NPTEL: Network Security, Prof. Gaurav S. Kasbekar, IIT Bombay", href: "https://onlinecourses.nptel.ac.in/noc25_ee54/preview" },
      { label: "Virtual lab: Cryptography (IIIT Hyderabad)", href: "https://cse29-iiith.vlabs.ac.in/" },
    ],
  },
  {
    slug: "robotics",
    name: "Robotics",
    shortName: "Robotics",
    code: "2626PE12",
    group: "elective",
    modules: [
      {
        number: 1,
        title: "Introduction to robotics and kinematics",
        topics:
          "Definition, history and applications of robotics, types of robots (mobile, industrial, humanoid, etc.), components of a robot: sensors, actuators, controllers, coordinate frames, rotation matrices, transformation matrices, forward and inverse kinematics for manipulators (2 DOF, 3 DOF examples), Denavit-Hartenberg (DH) representation.",
      },
      {
        number: 2,
        title: "Dynamics and control of robots",
        topics:
          "Introduction to robot dynamics (Newton-Euler, Lagrangian formulation), equations of motion for simple manipulators, trajectory planning and interpolation (linear, polynomial), joint space and Cartesian space trajectory planning, control strategies: PID, feed forward, impedance and adaptive control, introduction to motion planning.",
      },
      {
        number: 3,
        title: "Robot sensors, actuators and perception",
        topics:
          "Sensors: position, velocity, proximity, tactile, force, vision, actuators: electric motors (DC, servo, stepper), pneumatic, hydraulic, interfacing sensors and actuators to controllers (microcontrollers, PLCs), signal conditioning and data acquisition, introduction to computer vision in robotics, basics of object detection and distance measurement using sensors (e.g. LiDAR, cameras).",
      },
      {
        number: 4,
        title: "Mobile robotics and applications",
        topics:
          "Types of mobile robots (wheeled, legged, aerial, underwater), differential drive and kinematics of mobile robots, localization and mapping: SLAM (overview), GPS-based systems, path planning algorithms: A*, Dijkstra, RRT, introduction to ROS (Robot Operating System), real-world applications: AGVs, drones, industrial automation, medical robots, introduction to AI-ML in robotics.",
      },
    ],
    textbooks: [
      'John J. Craig, "Introduction to Robotics: Mechanics and Control", Pearson Education, 3rd edition',
      'K. S. Fu, R. C. Gonzalez and C. S. G. Lee, "Robotics: Control, Sensing, Vision, and Intelligence", McGraw-Hill',
      'R. K. Mittal and I. J. Nagrath, "Robotics and Control", Tata McGraw-Hill',
      'Alonzo Kelly, "Mobile Robotics: Mathematics, Models, and Methods", Cambridge University Press',
      'Peter Corke, "Robotics, Vision and Control: Fundamental Algorithms in MATLAB", Springer',
      'Sebastian Thrun, Wolfram Burgard and Dieter Fox, "Probabilistic Robotics", MIT Press',
      'Kevin M. Lynch and Frank C. Park, "Modern Robotics: Mechanics, Planning, and Control", Cambridge University Press',
    ],
    courses: [
      { label: "NPTEL: Introduction to Robotics, IIT Madras", href: "https://nptel.ac.in/courses/107106090" },
      { label: "NPTEL: Sensors and Actuators, Prof. Hardik Jeetendra Pandya, IISc Bangalore", href: "https://onlinecourses.nptel.ac.in/noc21_ee32/preview" },
    ],
  },
  {
    slug: "ml",
    name: "Machine Learning",
    shortName: "ML",
    code: "2626PE13",
    group: "elective",
    modules: [
      {
        number: 1,
        title: "Introduction to machine learning and regression",
        topics:
          "Machine learning, types of ML algorithms, applications of ML, challenges of ML, training, testing and validation, bias and variance, over-fitting and under-fitting, concept of hypothesis, designing a learning system, regression: basic concepts and applications of regression, simple linear and multiple regression, evaluation measures for regression techniques.",
      },
      {
        number: 2,
        title: "Classification techniques",
        topics: "Naive Bayes classification, K-nearest neighbors, decision trees, support vector machines, evaluation measures for classification techniques.",
      },
      {
        number: 3,
        title: "Clustering and dimensionality reduction",
        topics:
          "Clustering: K-means clustering, hierarchical clustering, evaluation measures. Dimensionality reduction: principal components analysis, locally linear embedding (LLE), linear discriminant analysis.",
      },
      {
        number: 4,
        title: "Artificial neural networks",
        topics:
          "Biological neuron, artificial neuron model, activation functions, McCulloch-Pitts neuron model, learning paradigms, learning mechanisms: Hebbian, delta rule, perceptron, multilayer perceptron (MLP) and back propagation algorithm, convolution neural networks, and case studies.",
      },
    ],
    textbooks: [
      'Ethem Alpaydin, "Introduction to Machine Learning", The MIT Press, 4th edition, 2020',
      'Laurene Fausett, "Fundamentals of Neural Networks: Architectures, Algorithms and Applications", Pearson Education, 2008',
      'S. N. Sivanandam, S. Sumathi and S. N. Deepa, "Introduction to Neural Networks using MATLAB", McGraw Hill, 2006',
      'Simon Haykin, "Neural Networks: A Comprehensive Foundation", Prentice Hall International, 1999',
    ],
    courses: [
      { label: "NPTEL: Introduction to Machine Learning, Prof. Balaraman Ravindran", href: "https://nptel.ac.in/courses/106106139" },
      { label: "NPTEL: Mathematical Foundations for Machine Learning, Prof. Ashok Rao and Prof. Arulalan Rajan", href: "https://nptel.ac.in/courses/106108702" },
      { label: "NPTEL: Machine Learning for Core Engineering Disciplines, Prof. Ananth Govind Rajan", href: "https://nptel.ac.in/courses/127108778" },
    ],
  },
  {
    slug: "blockchain",
    name: "Blockchain",
    shortName: "Blockchain",
    code: "2626PE14",
    group: "elective",
    modules: [
      {
        number: 1,
        title: "Introduction to blockchain technology and cryptography",
        topics:
          "Basic blockchain concepts: history and evolution of blockchain, decentralization, distributed ledger, consensus, types of blockchains: public, private, consortium, blockchain components: blocks, nodes, miners, transactions, cryptographic foundations: hash functions, digital signatures, public-key cryptography, Merkle trees and their role in data integrity and verification, blockchain vs. traditional databases.",
      },
      {
        number: 2,
        title: "Blockchain architecture, consensus and cryptocurrencies",
        topics:
          "Blockchain architecture and variants, consensus mechanisms: Proof of Work (PoW), Proof of Stake (PoS), Delegated PoS, Practical Byzantine Fault Tolerance (PBFT), incentives and mining process, double-spending problem and how blockchain solves it, Bitcoin fundamentals: network, wallets, transactions, addresses, alternative cryptocurrencies overview, limitations and challenges of cryptocurrencies.",
      },
      {
        number: 3,
        title: "Smart contracts, blockchain platforms and development",
        topics:
          "Blockchain platforms: Ethereum, Hyperledger Fabric, IOTA, EOS, Corda, Ethereum architecture: account model, gas, transactions, smart contracts: concepts, lifecycle, features, Solidity programming basics: variables, functions, inheritance, error handling, events, development tools: Remix IDE, Truffle, Ganache, decentralized applications (DApps) development and deployment, overview of Blockchain as a Service (BaaS).",
      },
      {
        number: 4,
        title: "Applications, security, privacy and emerging trends",
        topics:
          "Blockchain applications: finance (DeFi), supply chain, healthcare, voting, digital identity, blockchain security architecture and risk management, privacy issues and techniques (zero-knowledge proofs, ring signatures), regulatory and policy considerations, blockchain project management and business strategies, advanced topics: integration with AI, IoT, big data analytics, case studies and recent advancements.",
      },
    ],
    textbooks: [
      'Arvind Narayanan, Joseph Bonneau, Edward Felten, Andrew Miller and Steven Goldfeder, "Bitcoin and Cryptocurrency Technologies", Princeton University Press, 1st edition, 2016',
      'Andreas M. Antonopoulos and Gavin Wood, "Mastering Ethereum: Building Smart Contracts and DApps", O\'Reilly Media, 1st edition',
      'Imran Bashir, "Mastering Blockchain: Unlocking the Power of Cryptocurrencies, Smart Contracts, and Decentralized Applications", Packt Publishing, 4th edition, 2023',
      'Antony Lewis, "The Basics of Bitcoins and Blockchains", Mango Media, 1st edition, 2018',
      'Don Tapscott and Alex Tapscott, "Blockchain Revolution: How the Technology Behind Bitcoin Is Changing Money, Business, and the World", Portfolio, 1st edition, 2016',
      'Sonali Vyas, Vinod Kumar Shukla, Shaurya Gupta and Ajay Prasad, "Blockchain Technology: Exploring Opportunities, Challenges, and Applications", CRC Press, 1st edition, 2023',
      'Bikramaditya Singhal, "Beginning Blockchain", Apress',
    ],
    courses: [{ label: "NPTEL: Blockchain and its Applications, Prof. Shamik Sural", href: "https://onlinecourses.nptel.ac.in/noc22_cs44/preview" }],
  },
  {
    slug: "cmos-digital",
    name: "CMOS Digital Circuit Design",
    shortName: "CDCD",
    code: "2626PE15",
    group: "elective",
    modules: [
      {
        number: 1,
        title: "CMOS logic fundamentals",
        topics:
          "Review of CMOS technology: CMOS inverter operation, voltage transfer characteristics (VTC), noise margins, power dissipation, propagation delay, power-delay product (PDP), sizing of transistors, logical effort: delay estimation using logical effort, fan-in, fan-out, path effort, design metrics: speed, power, area and scalability.",
      },
      {
        number: 2,
        title: "Static CMOS combinational logic",
        topics:
          "Static logic styles: complementary CMOS, ratioed logic (pseudo-NMOS, DCVSL), pass-transistor logic (PTL, CPL), transmission gate logic, design and analysis of NAND, NOR, XOR and multiplexers using CMOS logic, layout considerations for combinational logic gates, stick diagram and Euler path method.",
      },
      {
        number: 3,
        title: "Dynamic CMOS logic and timing",
        topics:
          "Dynamic logic families: domino logic, NORA logic, footed and footless circuits, charge sharing and leakage. Timing analysis: setup time, hold time, skew, clock jitter, clock distribution and clock gating. Noise and signal integrity: crosstalk, supply and ground bounce, power supply noise.",
      },
      {
        number: 4,
        title: "Sequential CMOS logic and testability",
        topics:
          "Sequential circuits: CMOS latches and flip-flops (SR, D, JK, T), dynamic and static implementations, finite state machine (FSM) design: Moore and Mealy machines, implementation using CMOS logic, design for testability: scan-based test, boundary-scan design, built-in self-test (BIST), test-pattern generation, fault models, automatic test-pattern generation (ATPG).",
      },
    ],
    textbooks: [
      'J. Rabaey, A. Chandrakasan and B. Nikolic, "Digital Integrated Circuits: A Design Perspective", Prentice Hall, 2nd edition, 2003',
      'N. H. E. Weste and D. M. Harris, "CMOS VLSI Design: A Circuits and Systems Perspective", Addison-Wesley, 4th edition, 2011',
      'R. Jacob Baker, "CMOS: Circuit Design, Layout, and Simulation", Wiley-IEEE Press, 3rd edition, 2010',
      'S. Kang and Y. Leblebici, "CMOS Digital Integrated Circuits: Analysis and Design", McGraw-Hill, 3rd edition, 2003',
      'D. A. Hodges, H. G. Jackson and R. A. Saleh, "Analysis and Design of Digital Integrated Circuits: In Deep Submicron Technology", McGraw-Hill, 3rd edition, 2004',
    ],
    courses: [
      { label: "NPTEL: CMOS Digital VLSI Design, Prof. Sudeb Dasgupta, IIT Roorkee", href: "https://nptel.ac.in/courses/108107129" },
      { label: "NPTEL: Digital IC Design, Prof. Janakiraman, IIT Madras", href: "https://nptel.ac.in/courses/108106158" },
      { label: "Virtual lab: Digital VLSI Design (IIT Guwahati)", href: "https://vlsi-iitg.vlabs.ac.in/" },
    ],
  },
  {
    slug: "esd-rtos",
    name: "Embedded System Design and RTOS",
    shortName: "ESD-RTOS",
    code: "2626PE16",
    group: "elective",
    modules: [
      {
        number: 1,
        title: "Introduction to STM32 and embedded programming",
        topics:
          "STM32 microcontroller overview (Cortex-M0/M3/M4/M7 families), development tools: STM32CubeIDE, STM32CubeMX, Keil, GPIO programming: LED blinking, push-button interfacing, LCD interfacing, timers and PWM: generating signals for motor and LED control, basics of ADC/DAC: sensor interfacing with STM32, debugging techniques: JTAG, SWD, debugging tools.",
      },
      {
        number: 2,
        title: "Peripherals and communication interfaces",
        topics:
          "Overview of serial communication protocols, UART communication: serial data transfer, debugging via USB, I2C and SPI: protocols, configuration and interfacing, EEPROM interfacing using SPI, real-time clock (RTC) interfacing using I2C.",
      },
      {
        number: 3,
        title: "Real-time systems concepts",
        topics:
          "Foreground/background systems, resource, shared resource, multitasking, task, context switch, kernel, scheduler, non-preemptive kernel, preemptive kernel, round robin scheduling, task priorities, static and dynamic priority, priority inversion, assigning task priorities, mutual exclusion, deadlock, memory requirements, advantages and disadvantages of real-time kernels.",
      },
      {
        number: 4,
        title: "RTOS",
        topics:
          "Introduction to FreeRTOS and its importance in embedded systems, task scheduling, task priorities and inter-task communication, synchronization mechanisms: mutex, semaphore, queues, real-time data acquisition using FreeRTOS.",
      },
    ],
    textbooks: [
      'J. W. Valvano, "Embedded Systems: Introduction to ARM Cortex-M Microcontrollers"',
      'D. Ibrahim, "ESP32 & STM32: Programming and Interfacing"',
      'J. Yiu, "The Definitive Guide to ARM Cortex-M3 and Cortex-M4 Processors"',
      'Richard Barry and the FreeRTOS team, "Mastering the FreeRTOS Real Time Kernel: A Hands-On Tutorial Guide"',
    ],
    courses: [
      { label: "NPTEL: Microprocessors and Microcontrollers, Prof. Santanu Chattopadhyay, IIT Kharagpur", href: "https://onlinecourses.nptel.ac.in/noc22_ee12/preview" },
      { label: "NPTEL: Embedded System Design with ARM, Prof. Indranil Sengupta and Prof. Kamalika Dutta, IIT Kharagpur", href: "https://onlinecourses.nptel.ac.in/noc22_cs93/preview" },
    ],
  },
];

export const libraryCourses: LibraryCourse[] = [...core, ...electives];

export function getLibraryCourse(slug: string): LibraryCourse | undefined {
  return libraryCourses.find((c) => c.slug === slug);
}
