import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../environments/environment';
import { Conversation } from '../interfaces/conversation.interface';
import { BehaviorSubject, Observable } from 'rxjs';

export interface ConversationUsage {
  plan: 'free' | 'pro' | 'business';
  limit: number;
  used: number;
  remaining: number;
  reached: boolean;
}

export interface ConversationUsageResponse {
  success: boolean;
  usage: ConversationUsage;
}

@Injectable({
  providedIn: 'root'
})

export class ConversationService {

  private http = inject(HttpClient);
  private apiUrl = `${environment.apiUrl}/conversations`;
  private usageSubject = new BehaviorSubject<ConversationUsage | null>(null);

  usage$ = this.usageSubject.asObservable();

  get currentUsage(): ConversationUsage | null {
    return this.usageSubject.value;
  }

  getConversations(): Observable<Conversation[]> {
    return this.http.get<Conversation[]>(
      this.apiUrl
    );
  }

  getConversationById(id: number) {
    return this.http.get<Conversation>(
      `${this.apiUrl}/${id}`
    );
  }

  getUsage(): Observable<ConversationUsageResponse> {
    return this.http.get<ConversationUsageResponse>(
      `${this.apiUrl}/usage`
    );
  }

  refreshUsage(): void {
    this.getUsage().subscribe({
      next: (response) => {
        this.usageSubject.next(response.usage);
      },
      error: (err) => {
        console.error('Error actualizando uso de conversaciones:', err);
      }
    });
  }
  
  createConversation(customerId: number) {
    return this.http.post<Conversation>(
      `${environment.apiUrl}/conversations`,
      {
        customerId
      }
    );
  }
}