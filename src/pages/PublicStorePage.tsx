import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import gsap from 'gsap';
import {
  Flame,
  ShoppingBag,
  Plus,
  Minus,
  Trash2,
  MapPin,
  Clock,
  CheckCircle2,
  X,
  Truck,
  Store,
  CreditCard,
  Banknote,
  QrCode,
  Search,
  Sun,
  Moon,
  MessageCircle,
  ArrowLeft,
  Sparkles,
  UserCheck,
  LogOut,
} from 'lucide-react';
import type { CartItem, PaymentMethod, Product, ProductCategory, Workspace } from '../types';
import { fetchPublicStore, submitPublicOrder, verifyPublicAttendant } from '../services/api';
import { useTheme } from '../contexts/ThemeContext';
import { useNiche } from '../contexts/NicheContext';
import { NICHE_LIST, type NicheId } from '../config/niches';
import { useToast } from '../components/Toast';
import { useAuth } from '../contexts/AuthContext';
import { sanitizePhoneNumber } from '../utils/phone';
import {
  calculateDeliveryFee,
  calculateItemUnitPrice,
  formatCurrencyBRL,
} from '../utils/orderMath';
import { MOTION_EASE, q } from '../utils/motion';

const DEFAULT_BANNER = '/src/assets/images/hero_churrasquinho_brasa_1795573283202.jpg';

const CATEGORY_TABS: Array<{ key: 'all' | ProductCategory; label: string }> = [
  { key: 'all', label: 'Todos' },
  { key: 'espetinho', label: 'Espetinhos' },
  { key: 'combo', label: 'Combos' },
  { key: 'porcao', label: 'Porções' },
  { key: 'bebida', label: 'Bebidas' },
  { key: 'acompanhamento', label: 'Acompanhamentos' },
];

interface ReceiptState {
  order_code: string;
  customer_name: string;
  customer_phone: string;
  delivery_type: 'delivery' | 'pickup';
  delivery_address: string;
  neighborhood: string;
  payment_method: PaymentMethod;
  items: CartItem[];
  subtotal: number;
  delivery_fee: number;
  total: number;
  whatsapp_notified: boolean;
}

export function PublicStorePage() {
  const { niche, nicheId, allNiches, setNicheId } = useNiche();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const mesaParam = searchParams.get('mesa')?.trim() || '';
  const garcomParam = searchParams.get('garcom') === '1';
  const { slug = niche.demoStore.slug } = useParams<{ slug: string }>();
  const { theme, toggleTheme } = useTheme();
  const { isAuthenticated } = useAuth();
  const { notify } = useToast();

  const isDemoStoreSlug = NICHE_LIST.some((n) => n.demoStore.slug === slug);

  const handlePublicNicheChange = (nextId: NicheId) => {
    setNicheId(nextId);
    const target = NICHE_LIST.find((n) => n.id === nextId);
    if (target) {
      navigate(`/loja/${target.demoStore.slug}`);
    }
  };

  const categoryTabs: Array<{ key: 'all' | ProductCategory; label: string }> = [
    { key: 'all', label: 'Todos' },
    { key: 'espetinho', label: niche.terminology.categories.espetinho },
    { key: 'combo', label: niche.terminology.categories.combo },
    { key: 'porcao', label: niche.terminology.categories.porcao },
    { key: 'bebida', label: niche.terminology.categories.bebida },
    { key: 'acompanhamento', label: niche.terminology.categories.acompanhamento },
  ];

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [store, setStore] = useState<Omit<Workspace, 'webhook_secret'> | null>(null);
  const [products, setProducts] = useState<Product[]>([]);

  // Catalog filters
  const [activeCategory, setActiveCategory] = useState<'all' | ProductCategory>('all');
  const [searchTerm, setSearchTerm] = useState('');

  // Customization modal state
  const [customizingProduct, setCustomizingProduct] = useState<Product | null>(null);
  const [modalQty, setModalQty] = useState(1);
  const [selectedExtraIds, setSelectedExtraIds] = useState<string[]>([]);

  // Cart & Checkout Drawer
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [deliveryType, setDeliveryType] = useState<'delivery' | 'pickup'>(
    mesaParam ? 'pickup' : 'delivery',
  );

  useEffect(() => {
    if (mesaParam) setDeliveryType('pickup');
  }, [mesaParam]);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [neighborhood, setNeighborhood] = useState('');
  const [address, setAddress] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('pix');
  const [changeFor, setChangeFor] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Order confirmation receipt
  const [receipt, setReceipt] = useState<ReceiptState | null>(null);

  // Attendant (Garçom) Mode
  const [attendant, setAttendant] = useState<{ id: string; name: string; pin: string } | null>(() => {
    try {
      const raw = window.sessionStorage.getItem(`bv_attendant_${slug}`);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });
  const [attendantModalOpen, setAttendantModalOpen] = useState(garcomParam);
  const [attendantPinInput, setAttendantPinInput] = useState('');
  const [verifyingPin, setVerifyingPin] = useState(false);
  const [tableInput, setTableInput] = useState(mesaParam);

  useEffect(() => {
    if (mesaParam) setTableInput(mesaParam);
  }, [mesaParam]);

  useEffect(() => {
    if (attendant) setDeliveryType('pickup');
  }, [attendant]);

  const handleAttendantLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setVerifyingPin(true);
    try {
      const res = await verifyPublicAttendant(slug, attendantPinInput);
      const sess = { id: res.attendant.id, name: res.attendant.name, pin: attendantPinInput };
      setAttendant(sess);
      window.sessionStorage.setItem(`bv_attendant_${slug}`, JSON.stringify(sess));
      setAttendantModalOpen(false);
      setAttendantPinInput('');
      setDeliveryType('pickup');
      notify(`Modo Garçom ativado: ${res.attendant.name}`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'PIN inválido.', 'error');
    } finally {
      setVerifyingPin(false);
    }
  };

  const handleAttendantLogout = () => {
    setAttendant(null);
    window.sessionStorage.removeItem(`bv_attendant_${slug}`);
    notify('Modo Garçom encerrado.', 'info');
  };

  const gridRef = useRef<HTMLDivElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const matched = NICHE_LIST.find((n) => n.demoStore.slug === slug);
    if (matched && matched.id !== nicheId) {
      setNicheId(matched.id);
    }
    setActiveCategory('all');
    let active = true;
    setLoading(true);
    setErrorMsg(null);
    fetchPublicStore(slug)
      .then((res) => {
        if (!active) return;
        setStore(res.store);
        setProducts(res.products);
        if (res.store.delivery_zones && res.store.delivery_zones.length > 0) {
          setNeighborhood(res.store.delivery_zones[0].name);
        }
      })
      .catch((err) => {
        if (!active) return;
        setErrorMsg(
          err instanceof Error ? err.message : 'Loja não encontrada ou indisponível.',
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug]);

  const accompaniments = useMemo(
    () => products.filter((p) => p.category === 'acompanhamento' && p.is_available),
    [products],
  );

  const visibleProducts = useMemo(() => {
    const qLower = searchTerm.trim().toLowerCase();
    return products.filter((p) => {
      if (!p.is_available) return false;
      if (activeCategory !== 'all' && p.category !== activeCategory) return false;
      if (
        qLower &&
        !p.name.toLowerCase().includes(qLower) &&
        !p.description.toLowerCase().includes(qLower)
      ) {
        return false;
      }
      return true;
    });
  }, [products, activeCategory, searchTerm]);

  // Subtle GSAP stagger on product grid filter
  useEffect(() => {
    if (!gridRef.current || loading) return;
    const cards = gridRef.current.querySelectorAll('.bv-store-card');
    if (cards.length > 0) {
      gsap.fromTo(
        cards,
        { opacity: 0, y: 14 },
        {
          opacity: 1,
          y: 0,
          duration: q(0.36),
          stagger: 0.03,
          ease: MOTION_EASE.archOut,
          clearProps: 'transform,opacity',
        },
      );
    }
  }, [activeCategory, loading]);

  useEffect(() => {
    if (cartOpen && drawerRef.current) {
      gsap.fromTo(
        drawerRef.current,
        { x: 40, opacity: 0 },
        {
          x: 0,
          opacity: 1,
          duration: q(0.3),
          ease: MOTION_EASE.archOut,
          clearProps: 'transform,opacity',
        },
      );
    }
  }, [cartOpen]);

  const phoneValidation = useMemo(() => {
    if (!customerPhone.trim()) return null;
    return sanitizePhoneNumber(customerPhone);
  }, [customerPhone]);

  const cartCount = useMemo(() => cart.reduce((acc, item) => acc + item.quantity, 0), [cart]);
  const subtotal = useMemo(
    () => cart.reduce((acc, item) => acc + item.unitPrice * item.quantity, 0),
    [cart],
  );

  const deliveryFee = useMemo(() => {
    if (!store) return 0;
    return calculateDeliveryFee({
      deliveryType,
      neighborhood,
      subtotal,
      defaultFee: store.delivery_fee_default,
      freeDeliveryAbove: store.free_delivery_above,
      zones: store.delivery_zones,
    });
  }, [store, deliveryType, neighborhood, subtotal]);

  const total = subtotal + deliveryFee;

  const missingForFreeDelivery = useMemo(() => {
    if (!store || !store.free_delivery_above || deliveryType !== 'delivery') return 0;
    return Math.max(0, store.free_delivery_above - subtotal);
  }, [store, deliveryType, subtotal]);

  const handleOpenProduct = (product: Product) => {
    const supportsExtras =
      accompaniments.length > 0 &&
      (product.category === 'espetinho' ||
        product.category === 'combo' ||
        product.category === 'porcao');

    if (supportsExtras) {
      setCustomizingProduct(product);
      setModalQty(1);
      setSelectedExtraIds([]);
      return;
    }

    // Add directly to cart
    addToCart(product, 1, []);
  };

  const addToCart = (product: Product, quantity: number, extras: Product[]) => {
    const unitPrice = calculateItemUnitPrice(product, extras);
    const extraKey = extras
      .map((e) => e.id)
      .sort()
      .join(',');
    const cartId = `${product.id}::${extraKey}`;

    setCart((prev) => {
      const existing = prev.find((i) => i.cartId === cartId);
      if (existing) {
        return prev.map((i) =>
          i.cartId === cartId ? { ...i, quantity: i.quantity + quantity } : i,
        );
      }
      return [...prev, { cartId, product, quantity, extras, unitPrice }];
    });

    notify(`${quantity}x ${product.name} adicionado à sacola.`, 'success');
  };

  const toggleExtraId = (id: string) => {
    setSelectedExtraIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const modalSelectedExtras = useMemo(
    () => accompaniments.filter((a) => selectedExtraIds.includes(a.id)),
    [accompaniments, selectedExtraIds],
  );

  const modalUnitPrice = useMemo(() => {
    if (!customizingProduct) return 0;
    return calculateItemUnitPrice(customizingProduct, modalSelectedExtras);
  }, [customizingProduct, modalSelectedExtras]);

  const confirmModalAdd = () => {
    if (!customizingProduct) return;
    addToCart(customizingProduct, modalQty, modalSelectedExtras);
    setCustomizingProduct(null);
  };

  const updateCartQty = (cartId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) =>
          item.cartId === cartId ? { ...item, quantity: item.quantity + delta } : item,
        )
        .filter((item) => item.quantity > 0),
    );
  };

  const removeCartItem = (cartId: string) => {
    setCart((prev) => prev.filter((item) => item.cartId !== cartId));
  };

  const handleCheckoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!store) return;

    if (cart.length === 0) {
      notify('Adicione pelo menos um item antes de finalizar.', 'error');
      return;
    }

    if (subtotal < store.min_order_value) {
      notify(
        `O pedido mínimo é ${formatCurrencyBRL(store.min_order_value)}.`,
        'error',
      );
      return;
    }

    if (!attendant && !customerName.trim()) {
      notify('Informe seu nome para identificar o pedido.', 'error');
      return;
    }

    let finalPhone = '';
    if (customerPhone.trim() || !attendant) {
      const phoneCheck = sanitizePhoneNumber(customerPhone);
      if (!phoneCheck.valid || !phoneCheck.sanitized) {
        notify(phoneCheck.error || 'Informe um WhatsApp válido com DDD.', 'error');
        return;
      }
      finalPhone = phoneCheck.sanitized;
    }

    const effectiveTable = tableInput.trim() || mesaParam;
    if (!attendant && deliveryType === 'delivery' && !address.trim()) {
      notify('Informe o endereço completo para entrega.', 'error');
      return;
    }

    const effectiveCustomerName =
      customerName.trim() ||
      (effectiveTable ? `Mesa ${effectiveTable}` : `Atendimento (${attendant?.name})`);

    setSubmitting(true);
    try {
      const res = await submitPublicOrder({
        slug: store.slug,
        customer_name: effectiveCustomerName,
        customer_phone: finalPhone,
        delivery_type: attendant ? 'pickup' : deliveryType,
        delivery_address: effectiveTable
          ? `Consumo na Mesa ${effectiveTable}`
          : deliveryType === 'delivery'
            ? address.trim()
            : `Retirada no balcão — ${store.address}`,
        neighborhood: effectiveTable
          ? `Mesa ${effectiveTable}`
          : deliveryType === 'delivery'
            ? neighborhood
            : 'Retirada',
        payment_method: paymentMethod,
        change_for:
          paymentMethod === 'dinheiro' && changeFor.trim()
            ? Number(changeFor.replace(',', '.')) || null
            : null,
        notes: effectiveTable
          ? `[Mesa ${effectiveTable}] ${notes.trim()}`.trim()
          : notes.trim(),
        table_number: effectiveTable,
        attendant_pin: attendant?.pin,
        send_to_production: Boolean(attendant),
        items: cart.map((item) => ({
          product_id: item.product.id,
          quantity: item.quantity,
          extra_ids: item.extras.map((ex) => ex.id),
        })),
      });

      setReceipt({
        order_code: res.order_code,
        customer_name: effectiveCustomerName,
        customer_phone: finalPhone,
        delivery_type: attendant ? 'pickup' : deliveryType,
        delivery_address: effectiveTable
          ? `Consumo na Mesa ${effectiveTable}`
          : deliveryType === 'delivery'
            ? address.trim()
            : `Retirada no balcão — ${store.address}`,
        neighborhood: effectiveTable
          ? `Mesa ${effectiveTable}`
          : deliveryType === 'delivery'
            ? neighborhood
            : 'Retirada',
        payment_method: paymentMethod,
        items: [...cart],
        subtotal: res.subtotal,
        delivery_fee: res.delivery_fee,
        total: res.total,
        whatsapp_notified: res.whatsapp_notified,
      });

      setCart([]);
      setCartOpen(false);
      notify(
        attendant
          ? `Pedido #${res.order_code} lançado para a Cozinha (${attendant.name})!`
          : `Pedido #${res.order_code} enviado com sucesso!`,
        'success',
      );
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'Não foi possível enviar seu pedido agora.',
        'error',
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-dvh bg-[var(--bg)] flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <div className="w-11 h-11 rounded-2xl bg-[var(--accent)] text-white mx-auto flex items-center justify-center animate-pulse">
            <Flame className="w-6 h-6" />
          </div>
          <p className="text-sm font-semibold text-[var(--ink-2)]">
            Acendendo a churrasqueira e carregando o cardápio...
          </p>
        </div>
      </div>
    );
  }

  if (errorMsg || !store) {
    return (
      <div className="min-h-dvh bg-[var(--bg)] flex items-center justify-center p-6">
        <div className="bv-card max-w-md w-full p-7 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-[var(--bad-soft)] text-[var(--bad)] mx-auto flex items-center justify-center">
            <Store className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-bold text-[var(--ink)]">Cardápio indisponível</h1>
          <p className="text-sm text-[var(--ink-2)]">
            {errorMsg || 'Verifique o endereço da churrascaria e tente novamente.'}
          </p>
          <div className="flex justify-center gap-3 pt-2">
            <Link to="/loja/brasa-demo" className="bv-btn-primary">
              Ver Loja Demonstração
            </Link>
            <Link to="/login" className="bv-btn-secondary">
              Painel CRM
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-[var(--bg)] text-[var(--ink)] pb-24">
      {/* Top Minimal Header */}
      <header className="sticky top-0 z-30 bg-[var(--bg)]/90 backdrop-blur-md border-b border-[var(--line)]">
        <div className="max-w-6xl mx-auto px-4 md:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-[var(--accent)] text-white flex items-center justify-center shrink-0">
              <Flame className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <p className="font-bold text-[15px] text-[var(--ink)] truncate leading-tight">
                  {store.name}
                </p>
                {mesaParam && (
                  <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-[var(--accent)] text-white shrink-0">
                    Mesa {mesaParam}
                  </span>
                )}
              </div>
              <p className="text-xs text-[var(--ink-3)] truncate">{store.opening_hours}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isDemoStoreSlug && (
              <label className="hidden md:flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[var(--card)] border border-[var(--line)] text-xs">
                <span className="text-[var(--ink-3)] font-medium">Nicho:</span>
                <select
                  aria-label="Trocar nicho da loja demo"
                  value={nicheId}
                  onChange={(e) => handlePublicNicheChange(e.target.value as NicheId)}
                  className="bg-transparent font-semibold text-[var(--ink)] focus:outline-none cursor-pointer"
                >
                  {allNiches.map((n) => (
                    <option key={n.id} value={n.id} className="bg-[var(--card)] text-[var(--ink)]">
                      {n.shortName}
                    </option>
                  ))}
                </select>
              </label>
            )}

            {attendant ? (
              <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[var(--good-soft)] border border-[var(--good)]/30 text-xs font-semibold text-[var(--good)]">
                <UserCheck className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{attendant.name}</span>
                <button
                  type="button"
                  onClick={handleAttendantLogout}
                  title="Sair do Modo Garçom"
                  className="ml-1 hover:text-[var(--bad)] cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setAttendantModalOpen(true)}
                className="bv-btn-secondary text-xs py-2 px-2.5"
                title="Entrar no Modo Garçom / Atendente"
              >
                <UserCheck className="w-3.5 h-3.5 text-[var(--accent)]" />
                <span className="hidden sm:inline">Atendente</span>
              </button>
            )}

            {isAuthenticated && (
              <Link
                to="/app"
                className="bv-btn-secondary text-xs py-2 px-3 hidden sm:inline-flex"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Painel CRM</span>
              </Link>
            )}

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Tema Claro' : 'Tema Escuro'}
              className="w-9 h-9 rounded-xl bg-[var(--card)] border border-[var(--line)] flex items-center justify-center text-[var(--ink-2)] hover:text-[var(--ink)] cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => setCartOpen(true)}
              data-testid="open-cart-button"
              className="bv-btn-primary py-2 px-3.5 text-sm"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>Sacola</span>
              <span className="font-mono-tabular px-1.5 py-0.5 rounded-md bg-white/20 text-xs">
                {cartCount}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Editorial Hero Banner */}
      <section className="max-w-6xl mx-auto px-4 md:px-6 pt-5 md:pt-7">
        <div className="relative rounded-[24px] overflow-hidden min-h-[250px] md:min-h-[300px] flex items-end bv-card-noir">
          <img
            src={store.banner_url || DEFAULT_BANNER}
            alt={store.name}
            className="absolute inset-0 w-full h-full object-cover opacity-55"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#11100F] via-[#11100F]/65 to-transparent" />

          <div className="relative z-10 w-full p-6 md:p-9 flex flex-col md:flex-row md:items-end justify-between gap-5">
            <div className="space-y-2.5 max-w-2xl">
              <p className="text-xs font-semibold tracking-widest uppercase text-[#FF9B82]">
                {niche.name} · Pedido Direto com Confirmação no WhatsApp
              </p>
              <h1 className="text-2xl md:text-4xl font-bold tracking-tight text-white leading-tight">
                {store.name}
              </h1>
              <p className="text-sm md:text-[15px] text-white/80 leading-relaxed">
                {store.description ||
                  'Espetinhos selecionados, assados na hora no carvão, acompanhados de farofa crocante e vinagrete fresco.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-white/85 font-medium shrink-0">
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-[#FF9B82]" />
                {store.address || 'Retirada e Delivery'}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-[#FF9B82]" />
                Pedido mínimo{' '}
                <strong className="font-mono-tabular text-white">
                  {formatCurrencyBRL(store.min_order_value)}
                </strong>
              </span>
              {store.free_delivery_above && (
                <span className="inline-flex items-center gap-1.5">
                  <Truck className="w-3.5 h-3.5 text-[#5CE1A4]" />
                  Frete grátis acima de{' '}
                  <strong className="font-mono-tabular text-white">
                    {formatCurrencyBRL(store.free_delivery_above)}
                  </strong>
                </span>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Order Confirmation Receipt Banner (if an order was just submitted) */}
      {receipt && (
        <section className="max-w-6xl mx-auto px-4 md:px-6 mt-6" data-testid="order-receipt">
          <div className="bv-card p-6 md:p-7 border border-[var(--good)]/30 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3.5">
                <div className="w-11 h-11 rounded-2xl bg-[var(--good-soft)] text-[var(--good)] flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-[var(--good)]">
                    Pedido Confirmado na Churrasqueira
                  </p>
                  <h2 className="text-xl font-bold text-[var(--ink)]">
                    Comprovante <span className="font-mono-tabular">#{receipt.order_code}</span>
                  </h2>
                  <p className="text-sm text-[var(--ink-2)] mt-0.5">
                    Obrigado, <strong>{receipt.customer_name}</strong>!{' '}
                    {receipt.whatsapp_notified
                      ? 'Enviamos os detalhes e atualizações do preparo para o seu WhatsApp.'
                      : 'Seu pedido já aparece no painel da cozinha.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setReceipt(null)}
                className="bv-btn-secondary self-start sm:self-center"
              >
                Fazer Novo Pedido
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-4 border-t border-[var(--line)] text-sm">
              <div className="md:col-span-2 space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-[var(--ink-3)]">
                  Itens do Pedido
                </p>
                {receipt.items.map((item) => (
                  <div
                    key={item.cartId}
                    className="flex items-start justify-between gap-3 py-1.5 border-b border-[var(--line)] last:border-0"
                  >
                    <div>
                      <p className="font-semibold text-[var(--ink)]">
                        {item.quantity}x {item.product.name}
                      </p>
                      {item.extras.length > 0 && (
                        <p className="text-xs text-[var(--ink-3)]">
                          Acompanhamentos: {item.extras.map((ex) => ex.name).join(', ')}
                        </p>
                      )}
                    </div>
                    <span className="font-mono-tabular font-semibold text-[var(--ink)] shrink-0">
                      {formatCurrencyBRL(item.unitPrice * item.quantity)}
                    </span>
                  </div>
                ))}
              </div>

              <div className="bv-card-sub p-4 space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-[var(--ink-3)]">Modalidade</span>
                  <span className="font-semibold text-[var(--ink)]">
                    {receipt.delivery_type === 'delivery' ? 'Entrega' : 'Retirada no balcão'}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[var(--ink-3)] shrink-0">Destino</span>
                  <span className="font-medium text-[var(--ink)] text-right">
                    {receipt.delivery_address}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--ink-3)]">WhatsApp</span>
                  <span className="font-mono-tabular text-[var(--ink)]">
                    +{receipt.customer_phone}
                  </span>
                </div>
                <div className="flex justify-between pt-2 border-t border-[var(--line)]">
                  <span className="text-[var(--ink-3)]">Subtotal</span>
                  <span className="font-mono-tabular">{formatCurrencyBRL(receipt.subtotal)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--ink-3)]">Entrega</span>
                  <span className="font-mono-tabular">
                    {receipt.delivery_fee === 0
                      ? 'Grátis'
                      : formatCurrencyBRL(receipt.delivery_fee)}
                  </span>
                </div>
                <div className="flex justify-between text-sm font-bold pt-2 border-t border-[var(--line)]">
                  <span>Total</span>
                  <span className="font-mono-tabular text-[var(--accent-text)]">
                    {formatCurrencyBRL(receipt.total)}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Sticky Category Filter Bar + Search */}
      <section className="sticky top-16 z-20 bg-[var(--bg)]/95 backdrop-blur-md border-b border-[var(--line)] mt-6">
        <div className="max-w-6xl mx-auto px-4 md:px-6 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
            {categoryTabs.map((tab) => {
              const active = activeCategory === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveCategory(tab.key)}
                  className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? 'bg-[var(--accent)] text-white shadow-sm'
                      : 'bg-[var(--card)] text-[var(--ink-2)] hover:text-[var(--ink)] border border-[var(--line)]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="relative w-full sm:w-64 shrink-0">
            <Search className="w-4 h-4 text-[var(--ink-4)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={`Buscar ${niche.terminology.categories.espetinho.toLowerCase()}, combo...`}
              className="bv-input pl-9 py-2 text-xs sm:text-sm"
            />
          </div>
        </div>
      </section>

      {/* Product Catalog Grid */}
      <main className="max-w-6xl mx-auto px-4 md:px-6 pt-6">
        {visibleProducts.length === 0 ? (
          <div className="bv-card p-10 text-center space-y-2">
            <p className="font-semibold text-[var(--ink)]">
              Nenhum item encontrado nesta categoria.
            </p>
            <p className="text-sm text-[var(--ink-3)]">
              Tente limpar a busca ou explorar outra aba do cardápio.
            </p>
          </div>
        ) : (
          <div
            ref={gridRef}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5"
          >
            {visibleProducts.map((product) => (
              <article
                key={product.id}
                className="bv-store-card bv-card overflow-hidden flex flex-col justify-between group"
              >
                <div>
                  <div className="aspect-[4/3] w-full bg-[var(--card-2)] overflow-hidden relative">
                    {product.image_url ? (
                      <img
                        src={product.image_url}
                        alt={product.name}
                        loading="lazy"
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[var(--card-2)] to-[var(--well)] text-[var(--ink-4)]">
                        <Flame className="w-10 h-10 opacity-40" />
                      </div>
                    )}
                    {product.is_featured && (
                      <span className="absolute top-3 left-3 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#161413]/85 backdrop-blur-sm text-white text-[11px] font-semibold">
                        <Sparkles className="w-3 h-3 text-[#FF9B82]" />
                        Mais Pedido
                      </span>
                    )}
                  </div>

                  <div className="p-4 sm:p-5 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-bold text-[16px] text-[var(--ink)] leading-snug">
                        {product.name}
                      </h3>
                      <span className="font-mono-tabular font-bold text-[16px] text-[var(--accent-text)] shrink-0">
                        {formatCurrencyBRL(product.price)}
                      </span>
                    </div>

                    <p className="text-xs sm:text-[13px] text-[var(--ink-2)] line-clamp-2 leading-relaxed">
                      {product.description || 'Preparado na hora na brasa de carvão.'}
                    </p>

                    {product.max_free_extras > 0 &&
                      (product.category === 'espetinho' ||
                        product.category === 'combo' ||
                        product.category === 'porcao') && (
                        <p className="text-[11px] font-semibold text-[var(--good)]">
                          Inclui até {product.max_free_extras}{' '}
                          {product.max_free_extras === 1
                            ? 'acompanhamento grátis'
                            : 'acompanhamentos grátis'}
                        </p>
                      )}
                  </div>
                </div>

                <div className="px-4 sm:px-5 pb-4 sm:pb-5 pt-1 flex items-center justify-between gap-3">
                  <span className="text-xs text-[var(--ink-3)] font-medium">
                    {product.unit_label || 'Unidade'}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleOpenProduct(product)}
                    className="bv-btn-primary py-2 px-4 text-xs sm:text-sm"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Adicionar</span>
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </main>

      {/* Mobile Floating Cart Bar */}
      {cartCount > 0 && !cartOpen && (
        <div className="fixed left-4 right-4 bottom-4 z-30 md:hidden">
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="w-full bv-btn-primary py-3.5 px-5 justify-between rounded-2xl shadow-lg"
          >
            <span className="flex items-center gap-2">
              <ShoppingBag className="w-4 h-4" />
              <span>
                Ver sacola ({cartCount} {cartCount === 1 ? 'item' : 'itens'})
              </span>
            </span>
            <span className="font-mono-tabular font-bold">{formatCurrencyBRL(subtotal)}</span>
          </button>
        </div>
      )}

      {/* =====================================================================
          PRODUCT ACCOMPANIMENTS MODAL
         ===================================================================== */}
      {customizingProduct && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setCustomizingProduct(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bv-panel rounded-[24px] w-full max-w-lg max-h-[90dvh] flex flex-col overflow-hidden"
          >
            <div className="p-5 border-b border-[var(--line)] flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[var(--accent-text)]">
                  Personalizar Pedido
                </p>
                <h2 className="text-lg font-bold text-[var(--ink)]">{customizingProduct.name}</h2>
                <p className="text-xs text-[var(--ink-3)] mt-0.5">
                  {customizingProduct.description}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCustomizingProduct(null)}
                aria-label="Fechar"
                className="w-8 h-8 rounded-xl bg-[var(--card-2)] flex items-center justify-center text-[var(--ink-2)] shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-[var(--ink)]">{niche.terminology.extrasLabel}</h3>
                  <p className="text-xs text-[var(--ink-3)]">
                    {customizingProduct.max_free_extras > 0
                      ? `Os primeiros ${customizingProduct.max_free_extras} são grátis; extras são cobrados à parte.`
                      : 'Selecione os acompanhamentos desejados.'}
                  </p>
                </div>
                <span className="font-mono-tabular text-xs font-semibold text-[var(--ink-2)]">
                  {selectedExtraIds.length} selecionados
                </span>
              </div>

              <div className="space-y-2">
                {accompaniments.map((acc) => {
                  const selectedIndex = selectedExtraIds.indexOf(acc.id);
                  const isSelected = selectedIndex !== -1;
                  const wouldBeFree =
                    isSelected
                      ? selectedIndex < customizingProduct.max_free_extras
                      : selectedExtraIds.length < customizingProduct.max_free_extras;

                  return (
                    <label
                      key={acc.id}
                      className={`flex items-center justify-between gap-3 p-3 rounded-xl border transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-[var(--accent-soft)] border-[var(--accent)]'
                          : 'bg-[var(--card-2)] border-[var(--line)] hover:border-[var(--line-2)]'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleExtraId(acc.id)}
                          className="w-4 h-4 accent-[var(--accent)] rounded"
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[var(--ink)] truncate">
                            {acc.name}
                          </p>
                          {acc.description && (
                            <p className="text-xs text-[var(--ink-3)] truncate">
                              {acc.description}
                            </p>
                          )}
                        </div>
                      </div>

                      <span
                        className={`font-mono-tabular text-xs font-bold shrink-0 ${
                          wouldBeFree ? 'text-[var(--good)]' : 'text-[var(--ink-2)]'
                        }`}
                      >
                        {wouldBeFree ? 'Grátis' : `+ ${formatCurrencyBRL(acc.price)}`}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="p-5 border-t border-[var(--line)] bg-[var(--card-2)] flex items-center justify-between gap-4">
              <div className="flex items-center gap-2 bg-[var(--card)] border border-[var(--line-2)] rounded-xl p-1">
                <button
                  type="button"
                  onClick={() => setModalQty((qVal) => Math.max(1, qVal - 1))}
                  aria-label="Diminuir quantidade"
                  className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-[var(--card-2)] cursor-pointer"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="w-7 text-center font-mono-tabular font-bold text-sm">
                  {modalQty}
                </span>
                <button
                  type="button"
                  onClick={() => setModalQty((qVal) => qVal + 1)}
                  aria-label="Aumentar quantidade"
                  className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-[var(--card-2)] cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              <button
                type="button"
                onClick={confirmModalAdd}
                className="bv-btn-primary flex-1 py-2.5"
              >
                <span>Adicionar</span>
                <span className="font-mono-tabular">
                  · {formatCurrencyBRL(modalUnitPrice * modalQty)}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          SLIDE-OVER CART & CHECKOUT DRAWER
         ===================================================================== */}
      {cartOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex justify-end"
          onClick={() => setCartOpen(false)}
        >
          <div
            ref={drawerRef}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-[var(--card)] h-dvh flex flex-col shadow-2xl border-l border-[var(--line)]"
          >
            <div className="px-5 py-4 border-b border-[var(--line)] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <ShoppingBag className="w-5 h-5 text-[var(--accent)]" />
                <h2 className="text-base font-bold text-[var(--ink)]">Sua Sacola</h2>
              </div>
              <button
                type="button"
                onClick={() => setCartOpen(false)}
                aria-label="Fechar sacola"
                className="w-8 h-8 rounded-xl bg-[var(--card-2)] flex items-center justify-center text-[var(--ink-2)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {cart.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3">
                <div className="w-14 h-14 rounded-2xl bg-[var(--card-2)] text-[var(--ink-4)] flex items-center justify-center">
                  <ShoppingBag className="w-7 h-7" />
                </div>
                <p className="font-bold text-[var(--ink)]">Sua sacola está vazia</p>
                <p className="text-sm text-[var(--ink-3)]">
                  Escolha os itens e {niche.terminology.extrasLabel.toLowerCase()} para montar seu pedido.
                </p>
                <button
                  type="button"
                  onClick={() => setCartOpen(false)}
                  className="bv-btn-primary mt-2"
                >
                  Explorar Cardápio
                </button>
              </div>
            ) : (
              <form
                onSubmit={handleCheckoutSubmit}
                className="flex-1 flex flex-col overflow-hidden"
              >
                <div className="flex-1 overflow-y-auto p-5 space-y-5">
                  {/* Cart Items */}
                  <div className="space-y-3">
                    {cart.map((item) => (
                      <div
                        key={item.cartId}
                        className="bv-card-sub p-3.5 flex items-start justify-between gap-3"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold text-sm text-[var(--ink)] truncate">
                            {item.product.name}
                          </p>
                          {item.extras.length > 0 && (
                            <p className="text-xs text-[var(--ink-3)] mt-0.5">
                              + {item.extras.map((ex) => ex.name).join(', ')}
                            </p>
                          )}
                          <p className="font-mono-tabular text-xs font-bold text-[var(--accent-text)] mt-1">
                            {formatCurrencyBRL(item.unitPrice * item.quantity)}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => updateCartQty(item.cartId, -1)}
                            aria-label="Remover 1"
                            className="w-7 h-7 rounded-lg bg-[var(--card)] border border-[var(--line)] flex items-center justify-center cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="w-6 text-center font-mono-tabular text-xs font-bold">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateCartQty(item.cartId, 1)}
                            aria-label="Adicionar 1"
                            className="w-7 h-7 rounded-lg bg-[var(--card)] border border-[var(--line)] flex items-center justify-center cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeCartItem(item.cartId)}
                            aria-label="Remover item"
                            className="w-7 h-7 rounded-lg text-[var(--ink-4)] hover:text-[var(--bad)] flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Free Delivery Progress */}
                  {store.free_delivery_above && deliveryType === 'delivery' && (
                    <div className="p-3 rounded-xl bg-[var(--card-2)] border border-[var(--line)] text-xs space-y-1.5">
                      {missingForFreeDelivery > 0 ? (
                        <p className="text-[var(--ink-2)]">
                          Faltam{' '}
                          <strong className="font-mono-tabular text-[var(--accent-text)]">
                            {formatCurrencyBRL(missingForFreeDelivery)}
                          </strong>{' '}
                          para ganhar <strong>entrega grátis</strong>.
                        </p>
                      ) : (
                        <p className="text-[var(--good)] font-semibold">
                          Você ganhou entrega grátis neste pedido!
                        </p>
                      )}
                      <div className="h-1.5 w-full bg-[var(--well)] rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[var(--good)] rounded-full transition-all"
                          style={{
                            width: `${Math.min(
                              100,
                              (subtotal / store.free_delivery_above) * 100,
                            )}%`,
                          }}
                        />
                      </div>
                    </div>
                  )}

                  {/* Attendant Banner & Table Input */}
                  {attendant && (
                    <div className="p-3.5 rounded-xl bg-[var(--good-soft)] border border-[var(--good)]/30 space-y-2.5">
                      <div className="flex items-center justify-between text-xs font-bold text-[var(--good)]">
                        <span className="flex items-center gap-1.5">
                          <UserCheck className="w-4 h-4" />
                          Modo Garçom: {attendant.name}
                        </span>
                        <span className="text-[10px] uppercase tracking-wider">Vai direto p/ Cozinha</span>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[var(--ink-2)] mb-1">
                          Número da Mesa (ou Balcão)
                        </label>
                        <input
                          type="text"
                          value={tableInput}
                          onChange={(e) => setTableInput(e.target.value)}
                          placeholder="Ex: 05"
                          className="bv-input font-mono-tabular"
                        />
                      </div>
                    </div>
                  )}

                  {/* Delivery vs Pickup */}
                  {!attendant && (
                  <div className="space-y-2">
                    <label className="text-xs font-bold uppercase tracking-wider text-[var(--ink-3)]">
                      Como deseja receber?
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setDeliveryType('delivery')}
                        className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                          deliveryType === 'delivery'
                            ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent-text)]'
                            : 'bg-[var(--card-2)] border-[var(--line)] text-[var(--ink-2)]'
                        }`}
                      >
                        <Truck className="w-4 h-4" />
                        <span>Entrega</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeliveryType('pickup')}
                        className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                          deliveryType === 'pickup'
                            ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent-text)]'
                            : 'bg-[var(--card-2)] border-[var(--line)] text-[var(--ink-2)]'
                        }`}
                      >
                        <Store className="w-4 h-4" />
                        <span>Retirada (Grátis)</span>
                      </button>
                    </div>
                  </div>
                  )}

                  {/* Customer Info */}
                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs font-semibold text-[var(--ink-2)] mb-1">
                        {attendant ? 'Nome do cliente (opcional)' : 'Seu nome *'}
                      </label>
                      <input
                        type="text"
                        required={!attendant}
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        placeholder={attendant ? 'Opcional (padrão: Mesa)' : 'Ex: Maria Silva'}
                        className="bv-input"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[var(--ink-2)] mb-1">
                        {attendant ? 'WhatsApp do cliente (opcional)' : 'WhatsApp (com DDD) *'}
                      </label>
                      <input
                        type="tel"
                        required={!attendant}
                        value={customerPhone}
                        onChange={(e) => setCustomerPhone(e.target.value)}
                        placeholder="(11) 99999-1234"
                        className="bv-input font-mono-tabular"
                      />
                      {phoneValidation && (
                        <p
                          className={`text-[11px] mt-1 font-medium flex items-center gap-1 ${
                            phoneValidation.valid ? 'text-[var(--good)]' : 'text-[var(--bad)]'
                          }`}
                        >
                          <MessageCircle className="w-3 h-3 shrink-0" />
                          {phoneValidation.valid
                            ? `Validado: +${phoneValidation.sanitized}`
                            : phoneValidation.error}
                        </p>
                      )}
                    </div>

                    {deliveryType === 'delivery' && (
                      <>
                        {store.delivery_zones && store.delivery_zones.length > 0 && (
                          <div>
                            <label className="block text-xs font-semibold text-[var(--ink-2)] mb-1">
                              Bairro / Região
                            </label>
                            <select
                              value={neighborhood}
                              onChange={(e) => setNeighborhood(e.target.value)}
                              className="bv-input"
                            >
                              {store.delivery_zones.map((z) => (
                                <option key={z.name} value={z.name}>
                                  {z.name} — {formatCurrencyBRL(z.fee)} ({z.eta})
                                </option>
                              ))}
                            </select>
                          </div>
                        )}

                        <div>
                          <label className="block text-xs font-semibold text-[var(--ink-2)] mb-1">
                            Endereço completo e número *
                          </label>
                          <input
                            type="text"
                            required
                            value={address}
                            onChange={(e) => setAddress(e.target.value)}
                            placeholder="Rua, número, apto ou ponto de referência"
                            className="bv-input"
                          />
                        </div>
                      </>
                    )}
                  </div>

                  {/* Payment Method */}
                  <div className="space-y-2">
                    <label className="text-xs font-bold uppercase tracking-wider text-[var(--ink-3)]">
                      Forma de Pagamento
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {(
                        [
                          { id: 'pix', label: 'PIX', icon: QrCode },
                          { id: 'cartao', label: 'Cartão', icon: CreditCard },
                          { id: 'dinheiro', label: 'Dinheiro', icon: Banknote },
                        ] as const
                      ).map((pm) => {
                        const Icon = pm.icon;
                        const active = paymentMethod === pm.id;
                        return (
                          <button
                            key={pm.id}
                            type="button"
                            onClick={() => setPaymentMethod(pm.id)}
                            className={`flex flex-col items-center justify-center gap-1 py-2.5 px-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                              active
                                ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent-text)]'
                                : 'bg-[var(--card-2)] border-[var(--line)] text-[var(--ink-2)]'
                            }`}
                          >
                            <Icon className="w-4 h-4" />
                            <span>{pm.label}</span>
                          </button>
                        );
                      })}
                    </div>

                    {paymentMethod === 'dinheiro' && (
                      <div className="pt-1">
                        <label className="block text-xs font-semibold text-[var(--ink-2)] mb-1">
                          Precisa de troco para quanto? (opcional)
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={changeFor}
                          onChange={(e) => setChangeFor(e.target.value)}
                          placeholder="Ex: 100"
                          className="bv-input font-mono-tabular"
                        />
                      </div>
                    )}
                  </div>

                  {/* Notes */}
                  <div>
                    <label className="block text-xs font-semibold text-[var(--ink-2)] mb-1">
                      Observações do ponto da carne ou entrega
                    </label>
                    <textarea
                      rows={2}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Ex: Picanha ao ponto, sem cebola no vinagrete..."
                      className="bv-input resize-none"
                    />
                  </div>
                </div>

                {/* Drawer Footer Totals + Submit */}
                <div className="p-5 border-t border-[var(--line)] bg-[var(--card-2)] space-y-3">
                  <div className="space-y-1.5 text-xs">
                    <div className="flex justify-between text-[var(--ink-2)]">
                      <span>Subtotal</span>
                      <span className="font-mono-tabular">{formatCurrencyBRL(subtotal)}</span>
                    </div>
                    <div className="flex justify-between text-[var(--ink-2)]">
                      <span>Taxa de entrega</span>
                      <span className="font-mono-tabular">
                        {deliveryFee === 0 ? 'Grátis' : formatCurrencyBRL(deliveryFee)}
                      </span>
                    </div>
                    <div className="flex justify-between text-base font-bold text-[var(--ink)] pt-1.5 border-t border-[var(--line)]">
                      <span>Total</span>
                      <span className="font-mono-tabular text-[var(--accent-text)]">
                        {formatCurrencyBRL(total)}
                      </span>
                    </div>
                  </div>

                  {subtotal < store.min_order_value && (
                    <p className="text-[11px] font-semibold text-[var(--warn)] text-center">
                      Pedido mínimo de {formatCurrencyBRL(store.min_order_value)} (faltam{' '}
                      {formatCurrencyBRL(store.min_order_value - subtotal)})
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={submitting || subtotal < store.min_order_value}
                    data-testid="submit-public-order"
                    className="bv-btn-primary w-full py-3"
                  >
                    {submitting
                      ? 'Enviando pedido...'
                      : attendant
                        ? `Lançar para Produção · ${formatCurrencyBRL(total)}`
                        : `Finalizar Pedido · ${formatCurrencyBRL(total)}`}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Attendant PIN Login Modal */}
      {attendantModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setAttendantModalOpen(false)}
        >
          <form
            onSubmit={handleAttendantLogin}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bv-panel p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <UserCheck className="w-5 h-5 text-[var(--accent)]" />
                <h3 className="text-base font-bold text-[var(--ink)]">Acesso do Atendente</h3>
              </div>
              <button
                type="button"
                onClick={() => setAttendantModalOpen(false)}
                className="w-8 h-8 rounded-xl bg-[var(--card-2)] flex items-center justify-center text-[var(--ink-2)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[var(--ink-3)]">
              Digite seu PIN cadastrado nas Configurações para lançar pedidos direto da mesa para a cozinha.
            </p>
            <div>
              <label className="block text-xs font-semibold text-[var(--ink-2)] mb-1">
                PIN do Atendente (4 a 6 dígitos)
              </label>
              <input
                type="password"
                inputMode="numeric"
                autoFocus
                required
                value={attendantPinInput}
                onChange={(e) => setAttendantPinInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="••••"
                className="bv-input text-center text-lg tracking-widest font-mono-tabular"
              />
            </div>
            <button type="submit" disabled={verifyingPin} className="bv-btn-primary w-full py-2.5">
              {verifyingPin ? 'Verificando...' : 'Entrar como Atendente'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
