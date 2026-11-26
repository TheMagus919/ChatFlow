import {ChangeDetectorRef, Component, OnInit, ElementRef, ViewChild, HostListener} from '@angular/core';
import {CommonModule} from '@angular/common';
import {BaseChartDirective} from 'ng2-charts';
import {ChartConfiguration,ChartData,ChartType} from 'chart.js';
import {StatisticsService} from '../../services/statistics.service';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { Router } from '@angular/router';
import { NotificationService } from '../../services/notification.service';
import { Notification } from '../../interfaces/notification.interface';
import { HttpClient } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { environment } from '../../../environments/environment';

@Component({
  selector: 'app-statistics',

  standalone: true,

  imports: [
    CommonModule,
    BaseChartDirective,
    RouterLink,
    FormsModule
  ],

  templateUrl:
    './statistics.component.html',

  styleUrls:
    ['./statistics.component.scss']
})
export class StatisticsComponent
implements OnInit {
  
  stats: any;

  statusChartType:
  ChartType = 'doughnut';

  monthlyChartType:
  ChartType = 'bar';

  statusChartData:
  ChartData<'doughnut'> = {

    labels: [],

    datasets: [
      {
        data: []
      }
    ]

  };

  monthChartData:
  ChartData<'bar'> = {

    labels: [],

    datasets: [
      {
        data: [],
        label: 'Clientes'
      }
    ]

  };

  wonChartData:
  ChartData<'line'> = {

    labels: [],

    datasets: [
      {
        data: [],
        label: 'Ventas'
      }
    ]

  };

  showNotifications = false;
    
  unreadNotifications = 0;
    
  notifications: Notification[] = [];

  showProfileModal = false;

  editProfileMode = false;
  changePasswordMode = false;

  profileForm = {
    name: '',
    email: ''
  };

  profileLoading = false;
  profileMessage = '';
  profileError = '';

  passwordForm = {
    currentPassword: '',
    newPassword: '',
    confirmPassword: ''
  };

  passwordLoading = false;
  passwordMessage = '';
  passwordError = '';

  currentUser: {
    id: number;
    name: string;
    email: string;
    subscription: 'free' | 'pro' | 'business';
  } = {
    id: 0,
    name: '',
    email: '',
    subscription: 'free'
  };

  subscriptionPlan = 'free';
  subscriptionStatus = 'inactive';
  customersLimit = 10;
  renewalDate: string | null = null;
  subscriptionLoading = false;
  customersUsed = 0;

  @ViewChild('notificationsContainer')
  notificationsContainer!: ElementRef;

  constructor(
    private statisticsService:StatisticsService,
    private cdr: ChangeDetectorRef,
    private authService: AuthService,
    private router: Router,
    private notificationService: NotificationService,
    private http: HttpClient
  ) {}

  ngOnInit(): void {
    this.authService.currentUser$
    .subscribe(user => {
      if (user) {
        this.currentUser = user;
      }
    });
    this.loadNotifications();
    this.loadDashboard();
    
  }

  loadDashboard(): void {

    this.statisticsService
      .getDashboard()
      .subscribe({

        next: (res) => {

          this.stats = res;
          console.log('STATS:', res);
          this.customersUsed = res.totalCustomers ?? 0;
          this.buildStatusChart();
          
          this.buildMonthlyChart();

          this.buildWonChart();
          this.cdr.detectChanges();

        },

        error: (err) => {

          console.error(err);

        }

      });

  }

  buildStatusChart(): void {

    this.statusChartData = {

      labels: [

        'Nuevos',

        'En Conversación',

        'Ganados',

        'Perdidos',

        'Cerrados'

      ],

      datasets: [

        {

          data: [

            this.stats.newCustomers,

            this.stats.inConversation,

            this.stats.wonCustomers,

            this.stats.lostCustomers,

            this.stats.closedCustomers

          ]

        }

      ]

    };

  }

  buildMonthlyChart(): void {

    const months: Record<string, number> = {};

    this.stats.customers
      .forEach((customer: any) => {

        const date =
          new Date(
            customer.created_at
          );

        const key =
          date.toLocaleString(
            'es-AR',
            {
              month: 'short'
            }
          );

        months[key] =
          (months[key] || 0) + 1;

      });

    this.monthChartData = {

      labels:
        Object.keys(months),

      datasets: [

        {

          label:
            'Clientes Nuevos',

          data:
            Object.values(months)

        }

      ]

    };

  }

  buildWonChart(): void {

    const months:
    Record<string, number> = {};

    this.stats.customers
      .filter(
        (c: any) =>
          c.status === 'won'
      )

      .forEach((customer: any) => {

        const date =
          new Date(
            customer.updated_at
          );

        const key =
          date.toLocaleString(
            'es-AR',
            {
              month: 'short'
            }
          );

        months[key] =
          (months[key] || 0) + 1;

      });

    this.wonChartData = {

      labels:
        Object.keys(months),

      datasets: [

        {

          label:
            'Clientes Ganados',

          data:
            Object.values(months)

        }

      ]

    };

  }

  get conversionRate(): string {

    if (!this.stats)
      return '0';

    return (
      this.stats
        .conversionRate || 0
    ).toFixed(1);

  }

  public chartOptions: any = {
  responsive: true,
  maintainAspectRatio: false,

  plugins: {
    legend: {
      position: 'top'
    }
  }
};

  showLogoutModal = false;

  openLogoutModal(): void {
    this.showLogoutModal = true;
    this.disableScroll();
  }

  closeLogoutModal(): void {
    this.showLogoutModal = false;
    this.enableScroll()
  }

  confirmLogout(): void {
    this.enableScroll()
    this.closeLogoutModal();

    this.authService.logout();

    this.router.navigate([
      '/login'
    ]);

  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(
    event: MouseEvent
  ): void {

    if (!this.showNotifications) {
      return;
    }

    const clickedInside =
      this.notificationsContainer
        ?.nativeElement
        .contains(event.target);

    if (!clickedInside) {

      this.showNotifications = false;

      this.cdr.detectChanges();

    }

  }

  //NOTIFICACIONES Y USUARIO
  toggleNotifications(): void {
    this.showNotifications =
      !this.showNotifications;
  }

  openProfileModal(): void {
    this.profileLoading = true;
    this.profileError = '';
    this.profileMessage = '';

    this.authService.getMe().subscribe({
      next: (user) => {
        this.currentUser = user;

        this.profileForm = {
          name: user.name,
          email: user.email
        };

        this.editProfileMode = false;
        this.changePasswordMode = false;

        this.loadCurrentSubscription();

        this.profileLoading = false;
        this.showProfileModal = true;
        this.disableScroll();

        this.cdr.detectChanges();
      },

      error: (err) => {
        this.profileLoading = false;
        this.profileError =
          err?.error?.message ||
          'No se pudieron cargar los datos del perfil.';

        this.showProfileModal = true;
        this.disableScroll();

        this.cdr.detectChanges();
      }
    });
  }

  closeProfileModal(): void {
    this.showProfileModal = false;
    this.editProfileMode = false;
    this.changePasswordMode = false;
    this.enableScroll();
  }

  startEditProfile(): void {
    this.profileForm = {
      name: this.currentUser.name,
      email: this.currentUser.email
    };

    this.editProfileMode = true;
    this.profileMessage = '';
    this.profileError = '';
  }

  cancelEditProfile(): void {
    this.profileForm = {
      name: this.currentUser.name,
      email: this.currentUser.email
    };

    this.editProfileMode = false;
    this.profileMessage = '';
    this.profileError = '';
  }

  saveProfile(): void {
    const name = this.profileForm.name.trim();

    if (name.length < 2) {
      this.profileError = 'El nombre debe tener al menos 2 caracteres.';
      return;
    }

    if (name.length > 100) {
      this.profileError = 'El nombre no puede superar los 100 caracteres.';
      return;
    }

    this.profileLoading = true;
    this.profileError = '';
    this.profileMessage = '';

    this.authService.updateProfile(name).subscribe({
      next: (user) => {
        this.currentUser = user;

        this.profileForm = {
          name: user.name,
          email: user.email
        };

        this.editProfileMode = false;
        this.profileLoading = false;
        this.profileMessage = 'Perfil actualizado correctamente.';

        this.cdr.detectChanges();
      },

      error: (err) => {
        this.profileLoading = false;
        this.profileError =
          err?.error?.error ||
          err?.error?.message ||
          'No se pudo actualizar el perfil.';

        this.cdr.detectChanges();
      }
    });
  }

  openChangePassword(): void {
    this.changePasswordMode = true;

    this.passwordForm = {
      currentPassword: '',
      newPassword: '',
      confirmPassword: ''
    };

    this.passwordMessage = '';
    this.passwordError = '';
  }

  cancelChangePassword(): void {
    this.changePasswordMode = false;

    this.passwordForm = {
      currentPassword: '',
      newPassword: '',
      confirmPassword: ''
    };

    this.passwordMessage = '';
    this.passwordError = '';
  }

  savePassword(): void {
    const currentPassword = this.passwordForm.currentPassword.trim();
    const newPassword = this.passwordForm.newPassword.trim();
    const confirmPassword = this.passwordForm.confirmPassword.trim();

    this.passwordError = '';
    this.passwordMessage = '';

    if (!currentPassword) {
      this.passwordError = 'Ingresá tu contraseña actual.';
      return;
    }

    if (newPassword.length < 6) {
      this.passwordError =
        'La nueva contraseña debe tener al menos 6 caracteres.';
      return;
    }

    if (newPassword !== confirmPassword) {
      this.passwordError = 'Las contraseñas nuevas no coinciden.';
      return;
    }

    if (currentPassword === newPassword) {
      this.passwordError =
        'La nueva contraseña debe ser diferente a la actual.';
      return;
    }

    this.passwordLoading = true;

    this.authService.changePassword(
      currentPassword,
      newPassword
    ).subscribe({
      next: () => {
        this.passwordLoading = false;
        this.passwordMessage =
          'Contraseña actualizada correctamente.';

        this.passwordForm = {
          currentPassword: '',
          newPassword: '',
          confirmPassword: ''
        };

        this.cdr.detectChanges();
      },

      error: (err) => {
        this.passwordLoading = false;
        this.passwordError =
          err?.error?.message ||
          'No se pudo cambiar la contraseña.';

        this.cdr.detectChanges();
      }
    });
  }

  loadCurrentSubscription(): void {
    this.subscriptionLoading = true;

    this.http.get<any>(
      `${environment.apiUrl}/subscriptions/current`,
      {
        headers: {
          Authorization: `Bearer ${this.authService.getToken() || ''}`
        }
      }
    ).subscribe({
      next: (response) => {
        this.subscriptionPlan = response.plan || 'free';
        this.subscriptionStatus = response.status || 'inactive';
        this.customersLimit = Number(response.customersLimit) || 10;
        this.renewalDate = response.renewalDate || null;

        this.subscriptionLoading = false;
        this.cdr.detectChanges();
      },

      error: () => {
        this.subscriptionLoading = false;
        this.subscriptionPlan = this.currentUser.subscription || 'free';
        this.customersLimit = 10;
        this.cdr.detectChanges();
      }
    });
  }

  goToPricing(): void {
    this.enableScroll();
    this.router.navigate(['/pricing']);
  }

  get subscriptionPlanName(): string {
    switch (this.subscriptionPlan) {
      case 'pro':
        return 'Pro';
      case 'business':
        return 'Business';
      default:
        return 'Gratis';
    }
  }

  get subscriptionStatusName(): string {
    switch (this.subscriptionStatus) {
      case 'active':
        return 'Activa';
      case 'cancelled':
        return 'Cancelada';
      case 'past_due':
        return 'Pago pendiente';
      case 'inactive':
        return 'Sin suscripción';
      default:
        return this.subscriptionStatus;
    }
  }

  get customersUsagePercentage(): number {
    const used = Number(this.stats?.totalCustomers) || 0;

    if (this.customersLimit <= 0) {
      return 0;
    }

    return Math.min(
      100,
      Math.round((used / this.customersLimit) * 100)
    );
  }

  get formattedRenewalDate(): string {
    if (!this.renewalDate) {
      return '';
    }

    const date = new Date(this.renewalDate);

    if (Number.isNaN(date.getTime())) {
      return '';
    }

    return date.toLocaleDateString('es-AR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    });
  }

  get userInitials(): string {
    return this.currentUser.name
      ?.split(' ')
      .map(x => x[0])
      .join('')
      .toUpperCase()
      .substring(0, 2);
  }

  loadNotifications(): void {
    this.notificationService
      .getNotifications()
      .subscribe({
        next: (notifications: Notification[]) => {
          this.notifications = notifications;
          this.unreadNotifications =
            notifications.filter(
              notification => !notification.is_read
            ).length;
          this.cdr.detectChanges();
        },
        error: (err) => {
          console.error(err);
        }
      });
  }

  markAllNotificationsRead(): void {
    this.notificationService
      .markAllAsRead()
      .subscribe({
        next: () => {
          this.notifications =
            this.notifications.map(
              notification => ({
                ...notification,
                is_read: true
              })
            );
          this.unreadNotifications = 0;
          this.cdr.detectChanges();
        }
      });
  }

  markNotificationRead(
  notification: Notification
): void {

  if (notification.is_read) {
    return;
  }

  this.notificationService
      .markAsRead(notification.id)
      .subscribe({

        next: () => {

          notification.is_read = true;

          this.unreadNotifications =
            this.notifications.filter(
              n => !n.is_read
            ).length;

          this.cdr.detectChanges();

        },

        error: err => {
          console.error(err);
        }

      });

  }

  openNotification(
    notification: Notification
  ): void {

    this.markNotificationRead(
      notification
    );
    if (
      notification.type === 'message'
      &&
      notification.reference_id
    ) {

      this.router.navigate([
        '/conversations',
        notification.reference_id
      ]);
    }
  }

  private disableScroll(): void {
    document.body.style.overflow = 'hidden';
  }

  private enableScroll(): void {
    document.body.style.overflow = 'auto';
  }
}