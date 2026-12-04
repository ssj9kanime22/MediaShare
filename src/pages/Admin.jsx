import { useCallback, useEffect, useMemo, useState } from 'react';

import {
  Ban,
  Coins,
  Hammer,
  ScrollText,
  Search,
  ShieldAlert,
  Skull,
  Terminal,
  UserCheck,
  Users,
} from 'lucide-react';

import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import {
  Avatar,
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
  Field,
  Spinner,
  cx,
  inputClass,
  useToast,
} from '../components/ui.jsx';
import { formatCount, formatDateTime } from '../lib/format.js';
