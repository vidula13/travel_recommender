import { IMemberService, Member } from '../types/index.js';
import { mockMembers } from '../mocks/index.js';

export class MemberService implements IMemberService {
  async getMember(memberId: string): Promise<Member> {
    const member = mockMembers[memberId];

    if (!member) {
      throw new Error(`Member not found: ${memberId}`);
    }

    return member;
  }
}